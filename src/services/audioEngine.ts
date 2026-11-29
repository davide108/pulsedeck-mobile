import { createAudioPlayer, setAudioModeAsync, type AudioPlayer, type AudioStatus } from 'expo-audio'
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
  private tickListeners = new Set<TickListener>()
  private endedListeners = new Set<EndedListener>()
  private subscription: { remove: () => void } | null = null

  async ensureReady(): Promise<AudioPlayer> {
    if (!this.initialized) {
      this.initialized = true
      await setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: true,
        interruptionMode: 'doNotMix'
      }).catch(() => {})
    }

    if (!this.player) {
      const player = createAudioPlayer(null, {
        updateInterval: 250,
        keepAudioSessionActive: true
      })
      this.subscription = player.addListener('playbackStatusUpdate', (status: AudioStatus) => {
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
    const player = await this.ensureReady()
    this.finishedEmitted = false
    player.replace({ uri: track.uri, name: track.title })
    this.applyLockScreenMetadata(player, track)
    player.play()
  }

  async play(): Promise<void> {
    const player = await this.ensureReady()
    player.play()
  }

  pause(): void {
    this.player?.pause()
  }

  async seekTo(seconds: number): Promise<void> {
    const player = await this.ensureReady()
    const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
    this.finishedEmitted = false
    await player.seekTo(target)
  }

  updateLockScreenMetadata(track: MobileTrack): void {
    if (!this.player) return
    this.applyLockScreenMetadata(this.player, track)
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
      // Lock screen metadata is optional on unsupported targets (e.g. web preview)
    }
  }

  dispose(): void {
    this.subscription?.remove()
    this.subscription = null
    this.player?.clearLockScreenControls()
    this.player?.remove()
    this.player = null
    this.tickListeners.clear()
    this.endedListeners.clear()
  }
}

export const mobileAudioEngine = new MobileAudioEngine()
