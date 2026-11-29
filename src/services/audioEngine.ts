import {
  createAudioPlayer,
  setAudioModeAsync,
  setIsAudioActiveAsync,
  type AudioPlayer,
  type AudioStatus
} from 'expo-audio'
import { AppState, type NativeEventSubscription } from 'react-native'
import type { MobileTrack } from '../shared/types'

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

class MobileAudioEngine {
  private player: AudioPlayer | null = null
  private initialized = false
  private finishedEmitted = false
  private currentlyPlaying = false
  private currentTrack: MobileTrack | null = null
  private tickListeners = new Set<TickListener>()
  private endedListeners = new Set<EndedListener>()
  private subscription: { remove: () => void } | null = null
  private appStateSub: NativeEventSubscription | null = null

  async ensureReady(): Promise<AudioPlayer> {
    if (!this.initialized) {
      this.initialized = true
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix'
      }).catch(() => {})

      if (!this.appStateSub) {
        this.appStateSub = AppState.addEventListener('change', (nextState) => {
          // If the user pauses/stops and leaves the app, remove stale lock-screen/notification controls
          if (nextState === 'background' && !this.currentlyPlaying) {
            this.clearLockScreenControlsSafe()
          }
        })
      }
    }

    if (!this.player) {
      const player = createAudioPlayer(null, {
        updateInterval: 250,
        keepAudioSessionActive: false
      })
      this.subscription = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
        this.currentlyPlaying = Boolean(status.playing)
        const snapshot: PlaybackTickSnapshot = {
          isPlaying: Boolean(status.playing),
          isLoaded: Boolean(status.isLoaded),
          isBuffering: Boolean(status.isBuffering),
          currentTime: Number.isFinite(status.currentTime) ? status.currentTime : 0,
          duration: Number.isFinite(status.duration) ? status.duration : 0,
          error: status.error ?? null
        }

        for (const listener of this.tickListeners) {
          listener(snapshot)
        }

        if (status.didJustFinish && !this.finishedEmitted) {
          this.finishedEmitted = true
          this.currentlyPlaying = false
          for (const listener of this.endedListeners) {
            listener()
          }
        }
      })
      this.player = player
    }

    return this.player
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

  async loadAndPlay(track: MobileTrack): Promise<void> {
    await setIsAudioActiveAsync(true).catch(() => {})
    const player = await this.ensureReady()
    this.currentTrack = track
    this.finishedEmitted = false
    this.currentlyPlaying = true
    player.replace({ uri: track.uri, name: track.title })
    this.applyLockScreenMetadata(player, track)
    player.play()
  }

  async play(): Promise<void> {
    await setIsAudioActiveAsync(true).catch(() => {})
    const player = await this.ensureReady()
    this.currentlyPlaying = true
    if (this.currentTrack) {
      this.applyLockScreenMetadata(player, this.currentTrack)
    }
    player.play()
  }

  pause(): void {
    this.currentlyPlaying = false
    this.player?.pause()
  }

  async stopAndClearSession(): Promise<void> {
    this.currentlyPlaying = false
    this.currentTrack = null
    this.finishedEmitted = false
    try {
      this.player?.pause()
    } catch {
      // Ignore pause errors if idle
    }
    this.clearLockScreenControlsSafe()
    await setIsAudioActiveAsync(false).catch(() => {})
  }

  async seekTo(seconds: number): Promise<void> {
    const player = await this.ensureReady()
    const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
    this.finishedEmitted = false
    await player.seekTo(target)
  }

  updateLockScreenMetadata(track: MobileTrack): void {
    this.currentTrack = track
    if (!this.player) return
    this.applyLockScreenMetadata(this.player, track)
  }

  private clearLockScreenControlsSafe(): void {
    try {
      this.player?.clearLockScreenControls()
    } catch {
      // Optional on unsupported platforms
    }
  }

  private applyLockScreenMetadata(player: AudioPlayer, track: MobileTrack): void {
    try {
      player.setActiveForLockScreen(
        true,
        {
          title: track.title,
          artist: track.artist,
          albumTitle: track.album,
          ...(track.artworkUri ? { artworkUrl: track.artworkUri } : {})
        },
        {
          showSeekForward: true,
          showSeekBackward: true,
          seekForwardIntervalSeconds: 10,
          seekBackwardIntervalSeconds: 10
        }
      )
    } catch {
      // Lock screen metadata is optional on unsupported targets
    }
  }

  dispose(): void {
    this.appStateSub?.remove()
    this.appStateSub = null
    this.subscription?.remove()
    this.subscription = null
    this.clearLockScreenControlsSafe()
    this.player?.remove()
    this.player = null
    this.tickListeners.clear()
    this.endedListeners.clear()
  }
}

export const mobileAudioEngine = new MobileAudioEngine()
