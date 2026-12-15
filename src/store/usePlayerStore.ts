import { create } from 'zustand'
import {
  getCachedArtworkPalette,
  getCachedLyrics,
  getSetting,
  recordTrackPlay,
  saveCachedArtworkPalette,
  saveCachedLyrics,
  setSetting,
  updateLyricsOffset,
  updateTrackDuration
} from '../db/database'
import { mobileAudioEngine } from '../services/audioEngine'
import { checkForGithubUpdate, GITHUB_RELEASES_URL } from '../services/updateService'
import {
  extractThemePaletteFromUri,
  getMemoryCachedArtworkPalette,
  presetToResolvedPalette,
  seedMemoryArtworkPaletteCache
} from '../shared/artworkPalette'
import { fetchLyricsFromLrclib } from '../shared/lrclib'
import {
  buildShuffleOrder,
  moveUpcomingTrackId,
  resolveNormalNextTrack,
  resolveNormalPreviousTrack
} from '../shared/playbackOrder'
import {
  ACCENT_PRESETS,
  type AccentPresetId,
  type MobileTrack,
  type RepeatMode,
  type ResolvedThemePalette,
  type TrackLyrics,
  type UpdateCheckState
} from '../shared/types'

export type NowPlayingViewMode = 'artwork' | 'lyrics' | 'queue'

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
  dynamicThemeEnabled: boolean
  hapticsEnabled: boolean
  resolvedPalette: ResolvedThemePalette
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
  playNextInQueue: (track: MobileTrack) => void
  addToQueue: (track: MobileTrack) => void
  playFromQueueIndex: (index: number) => Promise<void>
  removeFromQueueAt: (index: number) => void
  removeFromQueue: (trackId: number) => void
  moveUpcomingTrack: (trackId: number, direction: 'up' | 'down') => void
  clearUpcomingQueue: () => void
  syncUpdatedTrack: (track: MobileTrack) => void
  syncLibrarySnapshot: (tracks: MobileTrack[]) => void
  setNowPlayingOpen: (open: boolean, view?: NowPlayingViewMode) => void
  loadLyricsForTrack: (track: MobileTrack, forceRefresh?: boolean) => Promise<void>
  adjustLyricsOffset: (deltaMs: number) => Promise<void>
  setAccentPreset: (preset: AccentPresetId) => void
  setDynamicThemeEnabled: (enabled: boolean) => void
  setHapticsEnabled: (enabled: boolean) => void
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

const SEEK_LOCK_DURATION_MS = 550

function normalizeShuffleIds(
  queueTracks: MobileTrack[],
  shuffleOrderIds: number[],
  activeTrackId: number | null
): number[] {
  const validSet = new Set(queueTracks.map((t) => t.id))
  const seen = new Set<number>()
  const existing: number[] = []
  for (const id of shuffleOrderIds) {
    if (validSet.has(id) && !seen.has(id)) {
      seen.add(id)
      existing.push(id)
    }
  }
  if (existing.length === queueTracks.length) {
    return existing
  }
  return buildShuffleOrder(queueTracks, activeTrackId)
}

function resolveEffectiveQueueOrder(
  queueTracks: MobileTrack[],
  shuffle: boolean,
  shuffleOrderIds: number[],
  activeTrack: MobileTrack | null
): { ordered: MobileTrack[]; activeIndex: number } {
  const base =
    queueTracks.length > 0 ? queueTracks : activeTrack ? [activeTrack] : []
  if (base.length === 0) {
    return { ordered: [], activeIndex: 0 }
  }

  let ordered = base
  if (shuffle && shuffleOrderIds.length > 0) {
    const byId = new Map(base.map((t) => [t.id, t]))
    const seen = new Set<number>()
    const shuffled: MobileTrack[] = []
    for (const id of shuffleOrderIds) {
      if (seen.has(id)) continue
      const track = byId.get(id)
      if (track) {
        seen.add(id)
        shuffled.push(track)
      }
    }
    for (const track of base) {
      if (!seen.has(track.id)) {
        shuffled.push(track)
      }
    }
    ordered = shuffled
  }

  const idx = activeTrack ? ordered.findIndex((t) => t.id === activeTrack.id) : 0
  return { ordered, activeIndex: idx >= 0 ? idx : 0 }
}

export const usePlayerStore = create<PlayerState>((set, get) => {
  let lyricsRequestSeq = 0
  let paletteRequestSeq = 0
  let seekLockUntilMs = 0
  let pendingSeekSec: number | null = null
  const backfilledDurationIds = new Set<number>()

  const syncNativeQueue = () => {
    const { queueTracks, shuffle, shuffleOrderIds, activeTrack, repeatMode } = get()
    if (!activeTrack) return
    const { ordered, activeIndex } = resolveEffectiveQueueOrder(
      queueTracks,
      shuffle,
      shuffleOrderIds,
      activeTrack
    )
    if (ordered.length > 0) {
      void mobileAudioEngine.syncQueuePreservingCurrent(ordered, activeIndex, repeatMode)
    }
  }

  const refreshResolvedPalette = () => {
    const { activeTrack, dynamicThemeEnabled, accentPreset } = get()
    const fallbackPreset = ACCENT_PRESETS[accentPreset] ?? ACCENT_PRESETS.indigo
    const seq = ++paletteRequestSeq
    const artworkUri = activeTrack?.artworkUri ?? null

    if (!dynamicThemeEnabled || !artworkUri) {
      set({ resolvedPalette: presetToResolvedPalette(fallbackPreset) })
      return
    }

    const memoryCached = getMemoryCachedArtworkPalette(artworkUri, fallbackPreset)
    if (memoryCached) {
      set({ resolvedPalette: memoryCached })
      return
    }

    void (async () => {
      try {
        let dbCached: ResolvedThemePalette | null = null
        try {
          dbCached = await getCachedArtworkPalette(artworkUri)
        } catch {
          dbCached = null
        }
        if (seq !== paletteRequestSeq) return

        if (dbCached && dbCached.isDynamic) {
          seedMemoryArtworkPaletteCache(artworkUri, fallbackPreset, dbCached)
          set({ resolvedPalette: dbCached })
          return
        }

        const palette = await extractThemePaletteFromUri(artworkUri, fallbackPreset)
        if (seq !== paletteRequestSeq) return
        set({ resolvedPalette: palette })
        if (palette.isDynamic) {
          void saveCachedArtworkPalette(artworkUri, palette).catch(() => {})
        }
      } catch {
        if (seq !== paletteRequestSeq) return
        set({ resolvedPalette: presetToResolvedPalette(fallbackPreset) })
      }
    })()
  }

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
    dynamicThemeEnabled: true,
    hapticsEnabled: true,
    resolvedPalette: presetToResolvedPalette(ACCENT_PRESETS.indigo),
    lyricsState: { ...EMPTY_LYRICS },
    playbackError: null,
    autoCheckUpdates: true,
    githubToken: '',
    updateState: { ...INITIAL_UPDATE_STATE },

    initPlayer: async () => {
      let shouldAutoCheck = get().autoCheckUpdates
      if (!get().initialized) {
        const [
          savedShuffle,
          savedRepeat,
          savedAccent,
          savedDynamicTheme,
          savedHaptics,
          savedAutoUpdate,
          savedToken
        ] = await Promise.all([
          getSetting<boolean>('shuffle', false),
          getSetting<RepeatMode>('repeatMode', 'off'),
          getSetting<AccentPresetId>('accentPreset', 'indigo'),
          getSetting<boolean>('dynamicThemeEnabled', true),
          getSetting<boolean>('hapticsEnabled', true),
          getSetting<boolean>('autoCheckUpdates', true),
          getSetting<string>('githubToken', '')
        ])
        shouldAutoCheck = savedAutoUpdate
        const safeAccent = ACCENT_PRESETS[savedAccent] ? savedAccent : 'indigo'
        set({
          initialized: true,
          shuffle: savedShuffle,
          repeatMode: savedRepeat,
          accentPreset: safeAccent,
          dynamicThemeEnabled: savedDynamicTheme,
          hapticsEnabled: savedHaptics,
          resolvedPalette: presetToResolvedPalette(ACCENT_PRESETS[safeAccent]),
          autoCheckUpdates: savedAutoUpdate,
          githubToken: savedToken
        })
        refreshResolvedPalette()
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

        let resolvedCurrentTime = snap.currentTime
        if (pendingSeekSec !== null) {
          const now = Date.now()
          const caughtUp = Math.abs(snap.currentTime - pendingSeekSec) <= 1.25
          if (caughtUp || now >= seekLockUntilMs) {
            pendingSeekSec = null
            seekLockUntilMs = 0
          } else {
            resolvedCurrentTime = pendingSeekSec
          }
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
            currentTime: resolvedCurrentTime,
            duration: nextDuration,
            ...(snap.error ? { playbackError: snap.error } : {})
          }
        })
      })

      const unsubEnded = mobileAudioEngine.onTrackEnded(() => {
        if (!get().activeTrack) return
        void get().skipNext('natural-end')
      })

      const unsubTrackChanged = mobileAudioEngine.onTrackChanged((nextTrack) => {
        const prev = get()
        const nextHistory =
          prev.activeTrack && prev.activeTrack.id !== nextTrack.id
            ? [prev.activeTrack, ...prev.historyStack].slice(0, 50)
            : prev.historyStack

        pendingSeekSec = null
        seekLockUntilMs = 0

        set({
          activeTrack: nextTrack,
          historyStack: nextHistory,
          currentTime: 0,
          duration: nextTrack.duration,
          playbackError: null,
          lyricsState: { ...EMPTY_LYRICS }
        })
        refreshResolvedPalette()

        void recordTrackPlay(nextTrack.id)
          .then((played) => {
            if (played) {
              get().syncUpdatedTrack(played)
            }
            if (get().nowPlayingView === 'lyrics' && get().nowPlayingOpen) {
              void get().loadLyricsForTrack(played ?? nextTrack)
            }
          })
          .catch(() => {})
      })

      if (shouldAutoCheck) {
        void get().checkForUpdates()
      }

      return () => {
        unsubTick()
        unsubEnded()
        unsubTrackChanged()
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

      pendingSeekSec = null
      seekLockUntilMs = 0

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
      refreshResolvedPalette()

      try {
        const { ordered, activeIndex } = resolveEffectiveQueueOrder(
          nextQueue,
          prev.shuffle,
          nextShuffleIds,
          track
        )
        await mobileAudioEngine.setQueueAndPlay(ordered, activeIndex, prev.repeatMode)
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
      pendingSeekSec = null
      seekLockUntilMs = 0
      await mobileAudioEngine.stopAndClearSession()
      set({
        activeTrack: null,
        isPlaying: false,
        isBuffering: false,
        currentTime: 0,
        duration: 0,
        nowPlayingOpen: false
      })
      refreshResolvedPalette()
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
        pendingSeekSec = null
        seekLockUntilMs = 0
        await mobileAudioEngine.stopAndClearSession()
        set({ isPlaying: false, currentTime: 0 })
        return
      }

      if (reason === 'natural-end' && state.repeatMode === 'one' && state.activeTrack) {
        pendingSeekSec = 0
        seekLockUntilMs = Date.now() + SEEK_LOCK_DURATION_MS
        await mobileAudioEngine.seekTo(0)
        await mobileAudioEngine.play()
        set({ currentTime: 0, isPlaying: true })
        return
      }

      await state.playTrack(resolved.nextTrack, undefined, true)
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

      await state.playTrack(resolved.prevTrack, undefined, false)
    },

    seekTo: async (seconds) => {
      const target = Math.max(0, Number.isFinite(seconds) ? seconds : 0)
      pendingSeekSec = target
      seekLockUntilMs = Date.now() + SEEK_LOCK_DURATION_MS
      set({ currentTime: target })
      await mobileAudioEngine.seekTo(target)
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
      syncNativeQueue()
    },

    cycleRepeatMode: () => {
      const current = get().repeatMode
      const next: RepeatMode =
        current === 'off' ? 'all' : current === 'all' ? 'one' : 'off'
      set({ repeatMode: next })
      void setSetting('repeatMode', next)
      mobileAudioEngine.setRepeatMode(next)
    },

    playNextInQueue: (track) => {
      const state = get()
      const activeId = state.activeTrack?.id ?? null
      if (activeId !== null && track.id === activeId) {
        return
      }

      const withoutTrack = state.queueTracks.filter((t) => t.id !== track.id)
      const activeIdx =
        activeId !== null ? withoutTrack.findIndex((t) => t.id === activeId) : -1

      let nextQueue: MobileTrack[]
      if (activeIdx !== -1) {
        nextQueue = [
          ...withoutTrack.slice(0, activeIdx + 1),
          track,
          ...withoutTrack.slice(activeIdx + 1)
        ]
      } else if (state.activeTrack) {
        nextQueue = [state.activeTrack, track, ...withoutTrack]
      } else {
        nextQueue = [track, ...withoutTrack]
      }

      let nextShuffleIds = state.shuffleOrderIds
      if (state.shuffle) {
        const baseIds = normalizeShuffleIds(
          state.queueTracks,
          state.shuffleOrderIds,
          activeId
        ).filter((id) => id !== track.id)

        if (activeId !== null) {
          const shuffleActiveIdx = baseIds.indexOf(activeId)
          nextShuffleIds =
            shuffleActiveIdx !== -1
              ? [
                  ...baseIds.slice(0, shuffleActiveIdx + 1),
                  track.id,
                  ...baseIds.slice(shuffleActiveIdx + 1)
                ]
              : [activeId, track.id, ...baseIds]
        } else {
          nextShuffleIds = [track.id, ...baseIds]
        }
      }

      set({ queueTracks: nextQueue, shuffleOrderIds: nextShuffleIds })
      syncNativeQueue()
    },

    addToQueue: (track) => {
      const state = get()
      const activeId = state.activeTrack?.id ?? null
      if (activeId !== null && track.id === activeId) {
        if (!state.queueTracks.some((t) => t.id === track.id)) {
          const nextQueue = [track, ...state.queueTracks]
          const nextShuffleIds = state.shuffle
            ? [track.id, ...state.shuffleOrderIds.filter((id) => id !== track.id)]
            : state.shuffleOrderIds
          set({ queueTracks: nextQueue, shuffleOrderIds: nextShuffleIds })
          syncNativeQueue()
        }
        return
      }

      const withoutTrack = state.queueTracks.filter((t) => t.id !== track.id)
      const nextQueue =
        activeId !== null &&
        state.activeTrack &&
        !withoutTrack.some((t) => t.id === activeId)
          ? [state.activeTrack, ...withoutTrack, track]
          : [...withoutTrack, track]

      let nextShuffleIds = state.shuffleOrderIds
      if (state.shuffle) {
        const baseIds = normalizeShuffleIds(
          state.queueTracks,
          state.shuffleOrderIds,
          activeId
        ).filter((id) => id !== track.id)

        if (activeId !== null && !baseIds.includes(activeId)) {
          nextShuffleIds = [activeId, ...baseIds, track.id]
        } else {
          nextShuffleIds = [...baseIds, track.id]
        }
      }

      set({ queueTracks: nextQueue, shuffleOrderIds: nextShuffleIds })
      syncNativeQueue()
    },

    playFromQueueIndex: async (index) => {
      const state = get()
      const target = state.queueTracks[index]
      if (!target) return
      await state.playTrack(target, undefined, true)
    },

    removeFromQueueAt: (index) => {
      const state = get()
      if (index < 0 || index >= state.queueTracks.length) return
      const target = state.queueTracks[index]
      if (!target || target.id === state.activeTrack?.id) return
      const nextQueue = state.queueTracks.filter((_, i) => i !== index)
      const nextShuffleIds = state.shuffle
        ? state.shuffleOrderIds.filter((id) => id !== target.id)
        : state.shuffleOrderIds
      set({ queueTracks: nextQueue, shuffleOrderIds: nextShuffleIds })
      syncNativeQueue()
    },

    removeFromQueue: (trackId) => {
      const state = get()
      if (state.activeTrack?.id === trackId) return
      const nextQueue = state.queueTracks.filter((t) => t.id !== trackId)
      if (nextQueue.length === state.queueTracks.length) return
      const nextShuffleIds = state.shuffle
        ? state.shuffleOrderIds.filter((id) => id !== trackId)
        : state.shuffleOrderIds
      set({ queueTracks: nextQueue, shuffleOrderIds: nextShuffleIds })
      syncNativeQueue()
    },

    moveUpcomingTrack: (trackId, direction) => {
      const state = get()
      const activeId = state.activeTrack?.id ?? null

      if (state.shuffle) {
        const baseIds = normalizeShuffleIds(
          state.queueTracks,
          state.shuffleOrderIds,
          activeId
        )
        const nextIds = moveUpcomingTrackId(baseIds, activeId, trackId, direction)
        if (nextIds === baseIds) return
        set({ shuffleOrderIds: nextIds })
        syncNativeQueue()
        return
      }

      const currentIds = state.queueTracks.map((t) => t.id)
      const nextIds = moveUpcomingTrackId(currentIds, activeId, trackId, direction)
      if (nextIds === currentIds) return
      const byId = new Map(state.queueTracks.map((t) => [t.id, t]))
      const nextQueue = nextIds
        .map((id) => byId.get(id))
        .filter((t): t is MobileTrack => t !== undefined)
      set({ queueTracks: nextQueue })
      syncNativeQueue()
    },

    clearUpcomingQueue: () => {
      const state = get()
      const active = state.activeTrack
      if (!active) {
        set({
          queueTracks: [],
          shuffleOrderIds: state.shuffle ? [] : state.shuffleOrderIds
        })
        return
      }

      if (state.shuffle) {
        const baseIds = normalizeShuffleIds(
          state.queueTracks,
          state.shuffleOrderIds,
          active.id
        )
        const activeShuffleIdx = baseIds.indexOf(active.id)
        const keptIds =
          activeShuffleIdx !== -1 ? baseIds.slice(0, activeShuffleIdx + 1) : [active.id]
        const keptSet = new Set(keptIds)
        const filteredQueue = state.queueTracks.filter((t) => keptSet.has(t.id))
        const nextQueue = filteredQueue.some((t) => t.id === active.id)
          ? filteredQueue
          : [active, ...filteredQueue]
        set({ queueTracks: nextQueue, shuffleOrderIds: keptIds })
        syncNativeQueue()
        return
      }

      const activeIdx = state.queueTracks.findIndex((t) => t.id === active.id)
      const nextQueue = activeIdx !== -1 ? state.queueTracks.slice(0, activeIdx + 1) : [active]
      set({ queueTracks: nextQueue })
      syncNativeQueue()
    },

    syncUpdatedTrack: (track) => {
      const prevArtworkUri = get().activeTrack?.artworkUri ?? null
      set((state) => ({
        activeTrack: state.activeTrack?.id === track.id ? track : state.activeTrack,
        queueTracks: state.queueTracks.map((t) => (t.id === track.id ? track : t)),
        historyStack: state.historyStack.map((t) => (t.id === track.id ? track : t))
      }))
      if (get().activeTrack?.id === track.id) {
        mobileAudioEngine.updateLockScreenMetadata(track)
        if ((track.artworkUri ?? null) !== prevArtworkUri) {
          refreshResolvedPalette()
        }
      }
    },

    syncLibrarySnapshot: (tracks) => {
      const prevArtworkUri = get().activeTrack?.artworkUri ?? null
      const byId = new Map(tracks.map((t) => [t.id, t]))
      set((state) => {
        const nextActive = state.activeTrack
          ? byId.get(state.activeTrack.id) ?? state.activeTrack
          : null
        const nextQueue =
          state.queueTracks.length > 0
            ? state.queueTracks.map((t) => byId.get(t.id) ?? t).filter((t) => byId.has(t.id))
            : tracks
        const validIds = new Set(nextQueue.map((t) => t.id))
        const nextShuffleIds = state.shuffle
          ? state.shuffleOrderIds.filter((id) => validIds.has(id))
          : state.shuffleOrderIds
        return {
          activeTrack: nextActive,
          queueTracks: nextQueue,
          shuffleOrderIds: nextShuffleIds,
          historyStack: state.historyStack.map((t) => byId.get(t.id) ?? t)
        }
      })
      if ((get().activeTrack?.artworkUri ?? null) !== prevArtworkUri) {
        refreshResolvedPalette()
      }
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
      const safePreset = ACCENT_PRESETS[preset] ? preset : 'indigo'
      set({ accentPreset: safePreset })
      void setSetting('accentPreset', safePreset)
      refreshResolvedPalette()
    },

    setDynamicThemeEnabled: (enabled) => {
      set({ dynamicThemeEnabled: enabled })
      void setSetting('dynamicThemeEnabled', enabled)
      refreshResolvedPalette()
    },

    setHapticsEnabled: (enabled) => {
      set({ hapticsEnabled: enabled })
      void setSetting('hapticsEnabled', enabled)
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
