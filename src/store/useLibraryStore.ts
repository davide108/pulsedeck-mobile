import { create } from 'zustand'
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  deleteTrack,
  getPlaylistTracks,
  getSetting,
  listPlaylists,
  listTracks,
  removeTrackFromPlaylist,
  renamePlaylist,
  setSetting,
  toggleTrackLike
} from '../db/database'
import { importAudioFilesViaPicker, scanDeviceMusicLibrary } from '../services/libraryScanner'
import type {
  BrowseSubTab,
  LibraryTab,
  MobileTrack,
  PlaylistRecord,
  SortDir,
  TrackSortBy
} from '../shared/types'
import { usePlayerStore } from './usePlayerStore'

interface LibraryState {
  isReady: boolean
  activeTab: LibraryTab
  browseSubTab: BrowseSubTab
  selectedArtist: string | null
  selectedAlbum: string | null
  tracks: MobileTrack[]
  playlists: PlaylistRecord[]
  selectedPlaylistId: number | null
  playlistTracks: MobileTrack[]
  searchQuery: string
  sortBy: TrackSortBy
  sortDir: SortDir
  skipShortClips: boolean
  isScanning: boolean
  scannedCount: number
  permissionDenied: boolean
  actionTrack: MobileTrack | null
  statusMessage: string | null

  initLibrary: () => Promise<void>
  refreshLibrary: () => Promise<void>
  setActiveTab: (tab: LibraryTab) => void
  setBrowseSubTab: (sub: BrowseSubTab) => void
  selectArtist: (artist: string | null) => void
  selectAlbum: (album: string | null) => void
  setSearchQuery: (query: string) => void
  setSort: (sortBy: TrackSortBy) => void
  setSkipShortClips: (enabled: boolean) => void
  scanDevice: () => Promise<void>
  importFiles: () => Promise<void>
  toggleTrackLike: (trackId: number, explicitLiked?: boolean) => Promise<void>
  removeTrackFromLibrary: (trackId: number) => Promise<void>

  selectPlaylist: (playlistId: number | null) => Promise<void>
  createPlaylist: (name: string) => Promise<PlaylistRecord>
  renamePlaylist: (playlistId: number, name: string) => Promise<void>
  deletePlaylist: (playlistId: number) => Promise<void>
  addTrackToPlaylist: (playlistId: number, trackId: number) => Promise<void>
  removeTrackFromPlaylist: (playlistId: number, trackId: number) => Promise<void>

  setActionTrack: (track: MobileTrack | null) => void
  clearStatusMessage: () => void
}

export const useLibraryStore = create<LibraryState>((set, get) => {
  const likeMutationSeq = new Map<number, number>()

  return {
    isReady: false,
    activeTab: 'songs',
    browseSubTab: 'artists',
    selectedArtist: null,
    selectedAlbum: null,
    tracks: [],
    playlists: [],
    selectedPlaylistId: null,
    playlistTracks: [],
    searchQuery: '',
    sortBy: 'artist',
    sortDir: 'asc',
    skipShortClips: true,
    isScanning: false,
    scannedCount: 0,
    permissionDenied: false,
    actionTrack: null,
    statusMessage: null,

    initLibrary: async () => {
      const [tracks, playlists, skipShortClips] = await Promise.all([
        listTracks(),
        listPlaylists(),
        getSetting<boolean>('skipShortClips', true)
      ])
      set({
        isReady: true,
        tracks,
        playlists,
        skipShortClips
      })
      usePlayerStore.getState().syncLibrarySnapshot(tracks)
    },

    refreshLibrary: async () => {
      const selectedPlaylistId = get().selectedPlaylistId
      const [tracks, playlists, playlistTracks] = await Promise.all([
        listTracks(),
        listPlaylists(),
        selectedPlaylistId !== null ? getPlaylistTracks(selectedPlaylistId) : Promise.resolve([])
      ])
      set({
        tracks,
        playlists,
        ...(selectedPlaylistId !== null ? { playlistTracks } : {})
      })
      usePlayerStore.getState().syncLibrarySnapshot(tracks)
    },

    setActiveTab: (tab) => set({ activeTab: tab }),

    setBrowseSubTab: (sub) =>
      set({ browseSubTab: sub, selectedArtist: null, selectedAlbum: null }),

    selectArtist: (artist) => set({ selectedArtist: artist }),
    selectAlbum: (album) => set({ selectedAlbum: album }),
    setSearchQuery: (query) => set({ searchQuery: query }),

    setSort: (sortBy) => {
      const state = get()
      const sortDir: SortDir =
        state.sortBy === sortBy
          ? state.sortDir === 'asc'
            ? 'desc'
            : 'asc'
          : sortBy === 'addedAt' || sortBy === 'playCount'
            ? 'desc'
            : 'asc'
      set({ sortBy, sortDir })
    },

    setSkipShortClips: (enabled) => {
      set({ skipShortClips: enabled })
      void setSetting('skipShortClips', enabled)
    },

    scanDevice: async () => {
      if (get().isScanning) return
      set({ isScanning: true, scannedCount: 0, permissionDenied: false, statusMessage: null })

      try {
        const res = await scanDeviceMusicLibrary({
          skipShortClipsSec: get().skipShortClips ? 15 : 0,
          onProgress: (scanned) => set({ scannedCount: scanned })
        })

        if (!res.granted) {
          set({
            isScanning: false,
            permissionDenied: true,
            statusMessage: 'Audio media permission is required to scan folders on your phone.'
          })
          return
        }

        await get().refreshLibrary()
        set({
          isScanning: false,
          statusMessage:
            res.imported > 0
              ? `Indexed ${res.imported} audio tracks from your device.`
              : 'Library scan complete — no new audio files found.'
        })
      } catch (err) {
        set({
          isScanning: false,
          statusMessage: err instanceof Error ? err.message : 'Device scan failed.'
        })
      }
    },

    importFiles: async () => {
      set({ statusMessage: null })
      try {
        const count = await importAudioFilesViaPicker()
        if (count > 0) {
          await get().refreshLibrary()
          set({ statusMessage: `Imported ${count} audio file${count === 1 ? '' : 's'}.` })
        }
      } catch (err) {
        set({
          statusMessage: err instanceof Error ? err.message : 'Failed to import audio files.'
        })
      }
    },

    toggleTrackLike: async (trackId, explicitLiked) => {
      const prevTracks = get().tracks
      const prevPlaylistTracks = get().playlistTracks
      const prevActionTrack = get().actionTrack
      const existing =
        prevTracks.find((t) => t.id === trackId) ??
        (usePlayerStore.getState().activeTrack?.id === trackId
          ? usePlayerStore.getState().activeTrack!
          : undefined)

      if (!existing) return

      const nextLiked = explicitLiked !== undefined ? explicitLiked : !existing.isLiked
      const nextLikedAt = nextLiked ? (existing.likedAt ?? Date.now()) : null
      const seq = (likeMutationSeq.get(trackId) ?? 0) + 1
      likeMutationSeq.set(trackId, seq)

      const patch = (t: MobileTrack): MobileTrack =>
        t.id === trackId ? { ...t, isLiked: nextLiked, likedAt: nextLikedAt } : t

      set((state) => ({
        tracks: state.tracks.map(patch),
        playlistTracks: state.playlistTracks.map(patch),
        actionTrack: state.actionTrack ? patch(state.actionTrack) : null
      }))
      usePlayerStore.getState().syncUpdatedTrack(patch(existing))

      try {
        const updated = await toggleTrackLike(trackId, nextLiked)
        if (likeMutationSeq.get(trackId) !== seq) return
        if (updated) {
          set((state) => ({
            tracks: state.tracks.map((t) => (t.id === updated.id ? updated : t)),
            playlistTracks: state.playlistTracks.map((t) => (t.id === updated.id ? updated : t)),
            actionTrack: state.actionTrack?.id === updated.id ? updated : state.actionTrack
          }))
          usePlayerStore.getState().syncUpdatedTrack(updated)
        }
      } catch (err) {
        if (likeMutationSeq.get(trackId) === seq) {
          set({
            tracks: prevTracks,
            playlistTracks: prevPlaylistTracks,
            actionTrack: prevActionTrack,
            statusMessage: err instanceof Error ? err.message : 'Failed to update liked state.'
          })
          usePlayerStore.getState().syncUpdatedTrack(existing)
        }
      }
    },

    removeTrackFromLibrary: async (trackId) => {
      await deleteTrack(trackId)
      set((state) => ({
        tracks: state.tracks.filter((t) => t.id !== trackId),
        playlistTracks: state.playlistTracks.filter((t) => t.id !== trackId),
        actionTrack: state.actionTrack?.id === trackId ? null : state.actionTrack
      }))
    },

    selectPlaylist: async (playlistId) => {
      if (playlistId === null) {
        set({ selectedPlaylistId: null, playlistTracks: [] })
        return
      }
      const playlistTracks = await getPlaylistTracks(playlistId)
      set({ selectedPlaylistId: playlistId, playlistTracks })
    },

    createPlaylist: async (name) => {
      const created = await createPlaylist(name)
      const playlists = await listPlaylists()
      set({ playlists })
      return created
    },

    renamePlaylist: async (playlistId, name) => {
      await renamePlaylist(playlistId, name)
      const playlists = await listPlaylists()
      set({ playlists })
    },

    deletePlaylist: async (playlistId) => {
      await deletePlaylist(playlistId)
      const playlists = await listPlaylists()
      set((state) => ({
        playlists,
        ...(state.selectedPlaylistId === playlistId
          ? { selectedPlaylistId: null, playlistTracks: [] }
          : {})
      }))
    },

    addTrackToPlaylist: async (playlistId, trackId) => {
      await addTrackToPlaylist(playlistId, trackId)
      await get().refreshLibrary()
    },

    removeTrackFromPlaylist: async (playlistId, trackId) => {
      await removeTrackFromPlaylist(playlistId, trackId)
      await get().refreshLibrary()
    },

    setActionTrack: (track) => set({ actionTrack: track }),
    clearStatusMessage: () => set({ statusMessage: null })
  }
})
