import {
  createAudioPlaylist,
  requestNotificationPermissionsAsync,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  type AudioLockScreenOptions,
  type AudioMetadata,
  type AudioPlaylist,
  type AudioPlaylistLoopMode,
  type AudioPlaylistStatus
} from 'expo-audio'
import { Platform } from 'react-native'
import {
  didRepeatOneWrapAround,
  resolveProgressAnchorSeekTarget,
  shouldTriggerProgressAnchorSync
} from '../shared/progressAnchor'
import type { MobileTrack, RepeatMode } from '../shared/types'

export interface PlaybackTickSnapshot {
  isPlaying: boolean
  isLoaded: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  error: string | null
}

type TickListener = (snapshot: PlaybackTickSnapshot) => void
type EndedListener = () => void
type TrackChangedListener = (track: MobileTrack) => void

const MAX_NATIVE_BEFORE = 20
const MAX_NATIVE_AFTER = 40

const LOCK_SCREEN_OPTIONS: AudioLockScreenOptions = {
  showNextTrack: true,
  showPreviousTrack: true,
  showSeekForward: false,
  showSeekBackward: false
}

function mapRepeatToLoopMode(repeatMode: RepeatMode): AudioPlaylistLoopMode {
  if (repeatMode === 'one') return 'single'
  if (repeatMode === 'all') return 'all'
  return 'none'
}

function buildLockScreenMetadata(track: MobileTrack): AudioMetadata {
  return {
    title: track.title,
    artist: track.artist,
    albumTitle: track.album,
    ...(track.artworkUri ? { artworkUrl: track.artworkUri } : {})
  }
}

function sliceNativeWindow(
  orderedTracks: MobileTrack[],
  activeIndex: number
): { windowTracks: MobileTrack[]; windowActiveIndex: number } {
  if (orderedTracks.length === 0) {
    return { windowTracks: [], windowActiveIndex: 0 }
  }
  const safeIndex = Math.max(0, Math.min(orderedTracks.length - 1, activeIndex))
  const start = Math.max(0, safeIndex - MAX_NATIVE_BEFORE)
  const end = Math.min(orderedTracks.length, safeIndex + MAX_NATIVE_AFTER + 1)
  return {
    windowTracks: orderedTracks.slice(start, end),
    windowActiveIndex: safeIndex - start
  }
}

class MobileAudioEngine {
  private playlist: AudioPlaylist | null = null
  private initialized = false
  private notificationPermissionRequested = false
  private lockScreenActive = false
  private finishedEmitted = false
  private isMutatingQueue = false
  private mutationClearTimer: ReturnType<typeof setTimeout> | null = null
  private pendingProgressAnchorSync = false
  private anchorNotBeforeMs = 0
  private lastObservedTime = 0
  private currentRepeatMode: RepeatMode = 'off'
  private currentTrack: MobileTrack | null = null
  private windowTracks: MobileTrack[] = []
  private currentWindowIndex = 0
  private tickListeners = new Set<TickListener>()
  private endedListeners = new Set<EndedListener>()
  private trackChangedListeners = new Set<TrackChangedListener>()
  private statusSub: { remove: () => void } | null = null
  private trackChangedSub: { remove: () => void } | null = null

  async ensureReady(): Promise<AudioPlaylist> {
    if (!this.initialized) {
      this.initialized = true
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMixPersistent'
      }).catch(() => {})

      if (Platform.OS === 'android' && !this.notificationPermissionRequested) {
        this.notificationPermissionRequested = true
        await requestNotificationPermissionsAsync().catch(() => {})
      }
    }

    if (!this.playlist) {
      const playlist = createAudioPlaylist({
        sources: [],
        updateInterval: 250,
        loop: 'none'
      })

      this.statusSub = playlist.addListener(
        'playlistStatusUpdate',
        (status: AudioPlaylistStatus) => {
          const rawError = (status as unknown as { error?: { message?: string } | string | null })
            .error
          const errorMessage =
            typeof rawError === 'string'
              ? rawError
              : rawError && typeof rawError === 'object' && typeof rawError.message === 'string'
                ? rawError.message
                : null

          const snapshot: PlaybackTickSnapshot = {
            isPlaying: Boolean(status.playing),
            isLoaded: Boolean(status.isLoaded),
            isBuffering: Boolean(status.isBuffering),
            currentTime: Number.isFinite(status.currentTime) ? status.currentTime : 0,
            duration: Number.isFinite(status.duration) ? status.duration : 0,
            error: errorMessage
          }

          const prevObservedTime = this.lastObservedTime
          this.lastObservedTime = snapshot.currentTime

          if (
            Platform.OS === 'android' &&
            !this.isMutatingQueue &&
            this.currentTrack !== null &&
            this.currentRepeatMode === 'one' &&
            didRepeatOneWrapAround(prevObservedTime, snapshot.currentTime, snapshot.duration)
          ) {
            this.updateLockScreenMetadata(this.currentTrack)
            this.armAndroidProgressAnchorSync(120)
          }

          if (
            Platform.OS === 'android' &&
            this.playlist === playlist &&
            shouldTriggerProgressAnchorSync({
              pending: this.pendingProgressAnchorSync,
              isMutatingQueue: this.isMutatingQueue,
              nowMs: Date.now(),
              notBeforeMs: this.anchorNotBeforeMs,
              isPlaying: snapshot.isPlaying,
              isLoaded: snapshot.isLoaded,
              isBuffering: snapshot.isBuffering,
              duration: snapshot.duration,
              currentTime: snapshot.currentTime
            })
          ) {
            this.pendingProgressAnchorSync = false
            const target = resolveProgressAnchorSeekTarget(snapshot.currentTime)
            void playlist.seekTo(target).catch(() => {})
          }

          for (const listener of this.tickListeners) {
            listener(snapshot)
          }

          if (
            status.didJustFinish &&
            !this.finishedEmitted &&
            !this.isMutatingQueue &&
            this.currentTrack !== null &&
            status.trackCount > 0 &&
            this.windowTracks.length > 0
          ) {
            this.finishedEmitted = true
            for (const listener of this.endedListeners) {
              listener()
            }
          }
        }
      )

      this.trackChangedSub = playlist.addListener(
        'trackChanged',
        ({ currentIndex }: { previousIndex: number; currentIndex: number }) => {
          if (this.isMutatingQueue || !this.currentTrack) return
          const nextTrack = this.windowTracks[currentIndex]
          if (!nextTrack) return
          if (
            currentIndex === this.currentWindowIndex &&
            this.currentTrack?.id === nextTrack.id
          ) {
            return
          }
          this.currentWindowIndex = currentIndex
          this.currentTrack = nextTrack
          this.finishedEmitted = false
          this.lastObservedTime = 0
          this.updateLockScreenMetadata(nextTrack)
          this.armAndroidProgressAnchorSync(120)
          for (const listener of this.trackChangedListeners) {
            listener(nextTrack)
          }
        }
      )

      this.playlist = playlist
    }

    return this.playlist
  }

  onPlaybackTick(listener: TickListener): () => void {
    this.tickListeners.add(listener)
    return () => {
      this.tickListeners.delete(listener)
    }
  }

  onTrackEnded(listener: EndedListener): () => void {
    this.endedListeners.add(listener)
    return () => {
      this.endedListeners.delete(listener)
    }
  }

  onTrackChanged(listener: TrackChangedListener): () => void {
    this.trackChangedListeners.add(listener)
    return () => {
      this.trackChangedListeners.delete(listener)
    }
  }

  private clearPendingProgressAnchor(): void {
    this.pendingProgressAnchorSync = false
    this.anchorNotBeforeMs = 0
  }

  private armAndroidProgressAnchorSync(delayMs: number): void {
    if (Platform.OS !== 'android') return
    // Wait briefly for lock-screen metadata to propagate to MediaSession, then
    // trigger DISCONTINUITY_REASON_SEEK on the next live playback status tick
    // once isPlaying && isLoaded && duration > 0 (immune to screen-off timer
    // throttling and buffering gaps).
    this.pendingProgressAnchorSync = true
    this.anchorNotBeforeMs = Date.now() + delayMs
  }

  private beginQueueMutation(): void {
    this.clearPendingProgressAnchor()
    if (this.mutationClearTimer) {
      clearTimeout(this.mutationClearTimer)
      this.mutationClearTimer = null
    }
    this.isMutatingQueue = true
  }

  private endQueueMutation(): void {
    if (this.mutationClearTimer) {
      clearTimeout(this.mutationClearTimer)
    }
    this.mutationClearTimer = setTimeout(() => {
      this.isMutatingQueue = false
      this.mutationClearTimer = null
    }, 350)
  }

  async setQueueAndPlay(
    orderedTracks: MobileTrack[],
    activeIndex: number,
    repeatMode: RepeatMode
  ): Promise<void> {
    await setIsAudioActiveAsync(true).catch(() => {})
    const playlist = await this.ensureReady()
    const { windowTracks, windowActiveIndex } = sliceNativeWindow(orderedTracks, activeIndex)
    const targetTrack = windowTracks[windowActiveIndex]
    if (!targetTrack) return

    const sameWindow =
      windowTracks.length === this.windowTracks.length &&
      windowTracks.every((t, i) => t.id === this.windowTracks[i]?.id)

    this.beginQueueMutation()
    this.finishedEmitted = false
    this.lastObservedTime = 0
    this.currentRepeatMode = repeatMode
    this.currentTrack = targetTrack
    this.currentWindowIndex = windowActiveIndex
    playlist.loop = mapRepeatToLoopMode(repeatMode)

    if (sameWindow && playlist.trackCount === windowTracks.length) {
      playlist.skipTo(windowActiveIndex)
    } else {
      this.windowTracks = windowTracks
      playlist.clear()
      for (const track of windowTracks) {
        playlist.add({ uri: track.uri, name: track.title })
      }
      if (windowActiveIndex > 0) {
        playlist.skipTo(windowActiveIndex)
      }
    }

    this.ensureLockScreenSession(playlist, targetTrack)
    playlist.play()
    this.armAndroidProgressAnchorSync(380)
    this.endQueueMutation()
  }

  async syncQueuePreservingCurrent(
    orderedTracks: MobileTrack[],
    activeIndex: number,
    repeatMode: RepeatMode
  ): Promise<void> {
    if (!this.playlist || !this.currentTrack) return
    const playlist = this.playlist
    const { windowTracks, windowActiveIndex } = sliceNativeWindow(orderedTracks, activeIndex)
    const targetTrack = windowTracks[windowActiveIndex]
    if (!targetTrack || targetTrack.id !== this.currentTrack.id) return

    this.currentRepeatMode = repeatMode
    playlist.loop = mapRepeatToLoopMode(repeatMode)

    const nativeCount = playlist.trackCount
    const nativeCur = playlist.currentIndex
    if (nativeCount === 0 || nativeCur < 0 || nativeCur >= nativeCount) {
      return
    }

    this.beginQueueMutation()
    // Update expected window state before mutating so trackChanged echoes are ignored
    this.windowTracks = windowTracks
    this.currentWindowIndex = windowActiveIndex

    // Remove items after the currently playing track
    for (let i = nativeCount - 1; i > nativeCur; i--) {
      playlist.remove(i)
    }
    // Remove items before the currently playing track (shifts current track to index 0)
    for (let i = nativeCur - 1; i >= 0; i--) {
      playlist.remove(i)
    }
    // Insert tracks preceding the active track (shifts current track to windowActiveIndex)
    for (let i = 0; i < windowActiveIndex; i++) {
      const t = windowTracks[i]
      playlist.insert({ uri: t.uri, name: t.title }, i)
    }
    // Append tracks following the active track
    for (let i = windowActiveIndex + 1; i < windowTracks.length; i++) {
      const t = windowTracks[i]
      playlist.add({ uri: t.uri, name: t.title })
    }
    this.endQueueMutation()
  }

  setRepeatMode(repeatMode: RepeatMode): void {
    this.currentRepeatMode = repeatMode
    if (!this.playlist) return
    this.playlist.loop = mapRepeatToLoopMode(repeatMode)
  }

  async play(): Promise<void> {
    await setIsAudioActiveAsync(true).catch(() => {})
    const playlist = await this.ensureReady()
    if (this.currentTrack) {
      this.ensureLockScreenSession(playlist, this.currentTrack)
    }
    playlist.play()
  }

  pause(): void {
    this.playlist?.pause()
  }

  async stopAndClearSession(): Promise<void> {
    this.beginQueueMutation()
    this.currentTrack = null
    this.windowTracks = []
    this.currentWindowIndex = 0
    this.lastObservedTime = 0
    this.finishedEmitted = true
    this.lockScreenActive = false
    try {
      this.playlist?.pause()
      this.playlist?.clear()
    } catch {
      // Ignore pause/clear errors if idle
    }
    this.clearLockScreenControlsSafe()
    await setIsAudioActiveAsync(false).catch(() => {})
    this.endQueueMutation()
  }

  async seekTo(seconds: number): Promise<void> {
    this.clearPendingProgressAnchor()
    const playlist = await this.ensureReady()
    const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
    this.lastObservedTime = target
    this.finishedEmitted = false
    await playlist.seekTo(target)
  }

  updateLockScreenMetadata(track: MobileTrack): void {
    this.currentTrack = track
    if (!this.playlist) return
    try {
      if (this.lockScreenActive) {
        this.playlist.updateLockScreenMetadata(buildLockScreenMetadata(track))
      } else {
        this.ensureLockScreenSession(this.playlist, track)
      }
    } catch {
      // Optional on unsupported targets
    }
  }

  private ensureLockScreenSession(playlist: AudioPlaylist, track: MobileTrack): void {
    const metadata = buildLockScreenMetadata(track)
    try {
      if (!this.lockScreenActive) {
        playlist.setActiveForLockScreen(true, metadata, LOCK_SCREEN_OPTIONS)
        this.lockScreenActive = true
      } else {
        playlist.updateLockScreenMetadata(metadata)
      }
    } catch {
      // Lock screen metadata is optional on unsupported targets
    }
  }

  private clearLockScreenControlsSafe(): void {
    try {
      this.playlist?.clearLockScreenControls()
    } catch {
      // Optional on unsupported platforms
    }
  }

  dispose(): void {
    this.clearPendingProgressAnchor()
    this.lastObservedTime = 0
    if (this.mutationClearTimer) {
      clearTimeout(this.mutationClearTimer)
      this.mutationClearTimer = null
    }
    this.isMutatingQueue = false
    this.statusSub?.remove()
    this.statusSub = null
    this.trackChangedSub?.remove()
    this.trackChangedSub = null
    this.clearLockScreenControlsSafe()
    this.lockScreenActive = false
    this.playlist?.destroy()
    this.playlist = null
    this.windowTracks = []
    this.currentTrack = null
    this.tickListeners.clear()
    this.endedListeners.clear()
    this.trackChangedListeners.clear()
  }
}

export const mobileAudioEngine = new MobileAudioEngine()
