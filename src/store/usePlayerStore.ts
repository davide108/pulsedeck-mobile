import { create } from 'zustand'
import {
  getCachedLyrics,
  getSetting,
  recordTrackPlay,
  saveCachedLyrics,
  setSetting,
  updateLyricsOffset,
  updateTrackDuration
} from '../db/database'
import { mobileAudioEngine } from '../services/audioEngine'
import { checkForGithubUpdate, GITHUB_RELEASES_URL } from '../services/updateService'
import { fetchLyricsFromLrclib } from '../shared/lrclib'
import {
  buildShuffleOrder,
  resolveNormalNextTrack,
  resolveNormalPreviousTrack
} from '../shared/playbackOrder'
import type {
  AccentPresetId,
  MobileTrack,
  RepeatMode,
  TrackLyrics,
  UpdateCheckState
} from '../shared/types'

export type NowPlayingViewMode = 'artwork' | 'lyrics'

export interface LyricsViewState {
  loading: boolean
  record: TrackLyrics | null
  error: string | null
}

interface PlayerState {
  initialized: boolean
  activeTrack: MobileTrack | null
  queueTracks: MobileTrack[]
  isPlaying: boolean
  isBuffering: boolean
  currentTime: number
  duration: number
  shuffle: boolean
  repeatMode: RepeatMode
  shuffleOrderIds: number[]
  historyStack: MobileTrack[]
  nowPlayingOpen: boolean
  nowPlayingView: NowPlayingViewMode
  accentPreset: AccentPresetId
  lyricsState: LyricsViewState
  playbackError: string | null
  autoCheckUpdates: boolean
  githubToken: string
  updateState: UpdateCheckState

  initPlayer: () => Promise<() => void>
  playTrack: (track: MobileTrack, contextTracks?: MobileTrack[], recordHistory?: boolean) => Promise<void>
  togglePlayPause: () => Promise<void>
  stopPlayback: () => Promise<void>
  skipNext: (reason?: 'natural-end' | 'manual-next') => Promise<void>
  skipPrevious: () => Promise<void>
  seekTo: (seconds: number) => Promise<void>
  toggleShuffle: () => void
  cycleRepeatMode: () => void
  syncUpdatedTrack: (track: MobileTrack) => void
  syncLibrarySnapshot: (tracks: MobileTrack[]) => void
  setNowPlayingOpen: (open: boolean, view?: NowPlayingViewMode) => void
  loadLyricsForTrack: (track: MobileTrack, forceRefresh?: boolean) => Promise<void>
  adjustLyricsOffset: (deltaMs: number) => Promise<void>
  setAccentPreset: (preset: AccentPresetId) => void
  clearPlaybackError: () => void
  checkForUpdates: () => Promise<void>
  setAutoCheckUpdates: (enabled: boolean) => void
  setGithubToken: (token: string) => void
}

const EMPTY_LYRICS: LyricsViewState = {
  loading: false,
  record: null,
  error: null
}

const INITIAL_UPDATE_STATE: UpdateCheckState = {
  status: 'idle',
  latestVersion: null,
  downloadUrl: null,
  releaseUrl: GITHUB_RELEASES_URL,
  notes: null,
  message: null
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  let lyricsRequestSeq = 0
  const backfilledDurationIds = new Set<number>()

  return {
    initialized: false,
    activeTrack: null,
    queueTracks: [],
    isPlaying: false,
    isBuffering: false,
    currentTime: 0,
    duration: 0,
    shuffle: false,
    repeatMode: 'off',
    shuffleOrderIds: [],
    historyStack: [],
    nowPlayingOpen: false,
    nowPlayingView: 'artwork',
    accentPreset: 'indigo',
    lyricsState: { ...EMPTY_LYRICS },
    playbackError: null,
    autoCheckUpdates: true,
    githubToken: '',
    updateState: { ...INITIAL_UPDATE_STATE },

    initPlayer: async () => {
      let shouldAutoCheck = get().autoCheckUpdates
      if (!get().initialized) {
        const [savedShuffle, savedRepeat, savedAccent, savedAutoUpdate, savedToken] =
          await Promise.all([
            getSetting<boolean>('shuffle', false),
            getSetting<RepeatMode>('repeatMode', 'off'),
            getSetting<AccentPresetId>('accentPreset', 'indigo'),
            getSetting<boolean>('autoCheckUpdates', true),
            getSetting<string>('githubToken', '')
          ])
        shouldAutoCheck = savedAutoUpdate
        set({
          initialized: true,
          shuffle: savedShuffle,
          repeatMode: savedRepeat,
          accentPreset: savedAccent,
          autoCheckUpdates: savedAutoUpdate,
          githubToken: savedToken
        })
      }

      await mobileAudioEngine.ensureReady().catch(() => {})

      const unsubTick = mobileAudioEngine.onPlaybackTick((snap) => {
        const prevActive = get().activeTrack
        if (
          snap.duration > 0 &&
          prevActive &&
          prevActive.duration <= 0 &&
          !backfilledDurationIds.has(prevActive.id)
        ) {
          backfilledDurationIds.add(prevActive.id)
          void updateTrackDuration(prevActive.id, snap.duration)
        }

        set((state) => {
          const nextDuration =
            snap.duration > 0
              ? snap.duration
              : state.activeTrack?.duration ?? state.duration
          const nextActiveTrack =
            snap.duration > 0 && state.activeTrack && state.activeTrack.duration <= 0
              ? { ...state.activeTrack, duration: snap.duration }
              : state.activeTrack
          return {
            activeTrack: nextActiveTrack,
            isPlaying: snap.isPlaying,
            isBuffering: snap.isBuffering,
            currentTime: snap.currentTime,
            duration: nextDuration,
            ...(snap.error ? { playbackError: snap.error } : {})
          }
        })
      })

      const unsubEnded = mobileAudioEngine.onTrackEnded(() => {
        void get().skipNext('natural-end')
      })

      if (shouldAutoCheck) {
        void get().checkForUpdates()
      }

      return () => {
        unsubTick()
        unsubEnded()
      }
    },

    playTrack: async (track, contextTracks, recordHistory = true) => {
      const prev = get()
      const nextQueue =
        contextTracks && contextTracks.length > 0
          ? contextTracks
          : prev.queueTracks.some((t) => t.id === track.id)
            ? prev.queueTracks
            : [track, ...prev.queueTracks]

      const nextHistory =
        recordHistory && prev.activeTrack && prev.activeTrack.id !== track.id
          ? [prev.activeTrack, ...prev.historyStack].slice(0, 50)
          : prev.historyStack

      const nextShuffleIds =
        prev.shuffle
          ? contextTracks
            ? buildShuffleOrder(nextQueue, track.id)
            : prev.shuffleOrderIds
          : prev.shuffleOrderIds

      set({
        activeTrack: track,
        queueTracks: nextQueue,
        historyStack: nextHistory,
        shuffleOrderIds: nextShuffleIds,
        currentTime: 0,
        duration: track.duration,
        isPlaying: true,
        playbackError: null,
        lyricsState: { ...EMPTY_LYRICS }
      })

      try {
        await mobileAudioEngine.loadAndPlay(track)
        const played = await recordTrackPlay(track.id)
        if (played) {
          get().syncUpdatedTrack(played)
        }
        if (get().nowPlayingView === 'lyrics' && get().nowPlayingOpen) {
          void get().loadLyricsForTrack(played ?? track)
        }
      } catch (err) {
        set({
          isPlaying: false,
          playbackError: err instanceof Error ? err.message : 'Unable to play this audio file.'
        })
      }
    },

    togglePlayPause: async () => {
      const state = get()
      if (!state.activeTrack) {
        if (state.queueTracks.length > 0) {
          await state.playTrack(state.queueTracks[0], state.queueTracks, false)
        }
        return
      }
      if (state.isPlaying) {
        mobileAudioEngine.pause()
        set({ isPlaying: false })
      } else {
        await mobileAudioEngine.play()
        set({ isPlaying: true })
      }
    },

    stopPlayback: async () => {
      await mobileAudioEngine.stopAndClearSession()
      set({
        activeTrack: null,
        isPlaying: false,
        isBuffering: false,
        currentTime: 0,
        duration: 0,
        nowPlayingOpen: false
      })
    },

    skipNext: async (reason = 'manual-next') => {
      const state = get()
      if (state.queueTracks.length === 0 && !state.activeTrack) return

      const ordered =
        state.queueTracks.length > 0
          ? state.queueTracks
          : state.activeTrack
            ? [state.activeTrack]
            : []

      const resolved = resolveNormalNextTrack({
        orderedTracks: ordered,
        shuffleOrderIds: state.shuffleOrderIds,
        currentTrackId: state.activeTrack?.id ?? null,
        shuffle: state.shuffle,
        repeatMode: state.repeatMode,
        reason
      })

      if (resolved.nextShuffleOrderIds) {
        set({ shuffleOrderIds: resolved.nextShuffleOrderIds })
      }

      if (!resolved.nextTrack) {
        await mobileAudioEngine.stopAndClearSession()
        set({ isPlaying: false, currentTime: 0 })
        return
      }

      if (reason === 'natural-end' && state.repeatMode === 'one' && state.activeTrack) {
        await mobileAudioEngine.seekTo(0)
        await mobileAudioEngine.play()
        set({ currentTime: 0, isPlaying: true })
        return
      }

      await state.playTrack(resolved.nextTrack, ordered, true)
    },

    skipPrevious: async () => {
      const state = get()
      if (!state.activeTrack) return

      if (state.currentTime > 3) {
        await state.seekTo(0)
        return
      }

      const resolved = resolveNormalPreviousTrack({
        orderedTracks: state.queueTracks,
        shuffleOrderIds: state.shuffleOrderIds,
        currentTrackId: state.activeTrack.id,
        shuffle: state.shuffle,
        repeatMode: state.repeatMode,
        historyStack: state.historyStack
      })

      if (!resolved.prevTrack) {
        await state.seekTo(0)
        return
      }

      if (resolved.consumedHistory) {
        set({ historyStack: state.historyStack.slice(1) })
      }

      await state.playTrack(resolved.prevTrack, state.queueTracks, false)
    },

    seekTo: async (seconds) => {
      set({ currentTime: Math.max(0, seconds) })
      await mobileAudioEngine.seekTo(seconds)
    },

    toggleShuffle: () => {
      const state = get()
      const nextShuffle = !state.shuffle
      const nextOrder =
        nextShuffle && state.queueTracks.length > 0
          ? buildShuffleOrder(state.queueTracks, state.activeTrack?.id ?? null)
          : []
      set({ shuffle: nextShuffle, shuffleOrderIds: nextOrder })
      void setSetting('shuffle', nextShuffle)
    },

    cycleRepeatMode: () => {
      const current = get().repeatMode
      const next: RepeatMode =
        current === 'off' ? 'all' : current === 'all' ? 'one' : 'off'
      set({ repeatMode: next })
      void setSetting('repeatMode', next)
    },

    syncUpdatedTrack: (track) => {
      set((state) => ({
        activeTrack: state.activeTrack?.id === track.id ? track : state.activeTrack,
        queueTracks: state.queueTracks.map((t) => (t.id === track.id ? track : t)),
        historyStack: state.historyStack.map((t) => (t.id === track.id ? track : t))
      }))
      if (get().activeTrack?.id === track.id) {
        mobileAudioEngine.updateLockScreenMetadata(track)
      }
    },

    syncLibrarySnapshot: (tracks) => {
      const byId = new Map(tracks.map((t) => [t.id, t]))
      set((state) => {
        const nextActive = state.activeTrack
          ? byId.get(state.activeTrack.id) ?? state.activeTrack
          : null
        const nextQueue =
          state.queueTracks.length > 0
            ? state.queueTracks.map((t) => byId.get(t.id) ?? t).filter((t) => byId.has(t.id))
            : tracks
        return {
          activeTrack: nextActive,
          queueTracks: nextQueue,
          historyStack: state.historyStack.map((t) => byId.get(t.id) ?? t)
        }
      })
    },

    setNowPlayingOpen: (open, view) => {
      const nextView = view ?? get().nowPlayingView
      set({ nowPlayingOpen: open, nowPlayingView: nextView })
      const active = get().activeTrack
      if (open && nextView === 'lyrics' && active) {
        const cachedForTrack = get().lyricsState.record?.trackId === active.id
        if (!cachedForTrack && !get().lyricsState.loading) {
          void get().loadLyricsForTrack(active)
        }
      }
    },

    loadLyricsForTrack: async (track, forceRefresh = false) => {
      const seq = ++lyricsRequestSeq
      set({ lyricsState: { loading: true, record: null, error: null } })

      try {
        if (!forceRefresh) {
          const cached = await getCachedLyrics(track.id)
          if (seq !== lyricsRequestSeq) return
          if (cached) {
            set({ lyricsState: { loading: false, record: cached, error: null } })
            return
          }
        }

        const remote = await fetchLyricsFromLrclib(track)
        if (seq !== lyricsRequestSeq) return

        if (!remote) {
          set({
            lyricsState: {
              loading: false,
              record: null,
              error: 'No lyrics found on LRCLIB for this track.'
            }
          })
          return
        }

        const record: TrackLyrics = {
          trackId: track.id,
          syncedLyrics: remote.syncedLyrics,
          plainLyrics: remote.plainLyrics,
          isInstrumental: remote.isInstrumental,
          offsetMs: 0,
          updatedAt: Date.now()
        }
        await saveCachedLyrics(record)
        if (seq !== lyricsRequestSeq) return
        set({ lyricsState: { loading: false, record, error: null } })
      } catch (err) {
        if (seq !== lyricsRequestSeq) return
        set({
          lyricsState: {
            loading: false,
            record: null,
            error: err instanceof Error ? err.message : 'Unable to fetch lyrics.'
          }
        })
      }
    },

    adjustLyricsOffset: async (deltaMs) => {
      const record = get().lyricsState.record
      if (!record) return
      const nextOffset = record.offsetMs + deltaMs
      set({
        lyricsState: {
          ...get().lyricsState,
          record: { ...record, offsetMs: nextOffset }
        }
      })
      await updateLyricsOffset(record.trackId, nextOffset)
    },

    setAccentPreset: (preset) => {
      set({ accentPreset: preset })
      void setSetting('accentPreset', preset)
    },

    clearPlaybackError: () => set({ playbackError: null }),

    checkForUpdates: async () => {
      set((state) => ({
        updateState: {
          ...state.updateState,
          status: 'checking',
          message: 'Checking GitHub Releases...'
        }
      }))
      const result = await checkForGithubUpdate(get().githubToken)
      set({ updateState: result })
    },

    setAutoCheckUpdates: (enabled) => {
      set({ autoCheckUpdates: enabled })
      void setSetting('autoCheckUpdates', enabled)
    },

    setGithubToken: (token) => {
      set({ githubToken: token })
      void setSetting('githubToken', token.trim())
    }
  }
})
