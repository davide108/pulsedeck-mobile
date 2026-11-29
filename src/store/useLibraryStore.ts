import { create } from 'zustand'
import {
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  deleteTrack,
  getPlaylistTracks,
  getSetting,
  listFolders,
  listPlaylists,
  listTracks,
  removeFolder,
  removeTrackFromPlaylist,
  renamePlaylist,
  setSetting,
  toggleTrackLike
} from '../db/database'
import {
  inspectTrackDetails,
  pickMusicFolder,
  scanMusicFolders,
  scanSingleMusicFolder
} from '../services/libraryScanner'
import type {
  BrowseSubTab,
  FolderRecord,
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
  folders: FolderRecord[]
  tracks: MobileTrack[]
  playlists: PlaylistRecord[]
  selectedPlaylistId: number | null
  playlistTracks: MobileTrack[]
  searchQuery: string
  sortBy: TrackSortBy
  sortDir: SortDir
  skipShortClips: boolean
  isScanning: boolean
  scanFolderName: string | null
  scannedCount: number
  foldersModalOpen: boolean
  actionTrack: MobileTrack | null
  detailsTrack: MobileTrack | null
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
  setFoldersModalOpen: (open: boolean) => void

  addFolderAndScan: () => Promise<void>
  rescanAllFolders: () => Promise<void>
  removeMusicFolder: (folderId: number) => Promise<void>
  toggleTrackLike: (trackId: number, explicitLiked?: boolean) => Promise<void>
  removeTrackFromLibrary: (trackId: number) => Promise<void>

  selectPlaylist: (playlistId: number | null) => Promise<void>
  createPlaylist: (name: string) => Promise<PlaylistRecord>
  renamePlaylist: (playlistId: number, name: string) => Promise<void>
  deletePlaylist: (playlistId: number) => Promise<void>
  addTrackToPlaylist: (playlistId: number, trackId: number) => Promise<void>
  removeTrackFromPlaylist: (playlistId: number, trackId: number) => Promise<void>

  setActionTrack: (track: MobileTrack | null) => void
  setDetailsTrack: (track: MobileTrack | null) => void
  openTrackDetails: (track: MobileTrack) => Promise<void>
  clearStatusMessage: () => void
}

export const useLibraryStore = create<LibraryState>((set, get) => {
  const likeMutationSeq = new Map<number, number>()
  let detailsInspectSeq = 0

  return {
    isReady: false,
    activeTab: 'songs',
    browseSubTab: 'artists',
    selectedArtist: null,
    selectedAlbum: null,
    folders: [],
    tracks: [],
    playlists: [],
    selectedPlaylistId: null,
    playlistTracks: [],
    searchQuery: '',
    sortBy: 'title',
    sortDir: 'asc',
    skipShortClips: true,
    isScanning: false,
    scanFolderName: null,
    scannedCount: 0,
    foldersModalOpen: false,
    actionTrack: null,
    detailsTrack: null,
    statusMessage: null,

    initLibrary: async () => {
      const [folders, tracks, playlists, skipShortClips] = await Promise.all([
        listFolders(),
        listTracks(),
        listPlaylists(),
        getSetting<boolean>('skipShortClips', true)
      ])
      set({
        isReady: true,
        folders,
        tracks,
        playlists,
        skipShortClips
      })
      usePlayerStore.getState().syncLibrarySnapshot(tracks)
    },

    refreshLibrary: async () => {
      const selectedPlaylistId = get().selectedPlaylistId
      const [folders, tracks, playlists, playlistTracks] = await Promise.all([
        listFolders(),
        listTracks(),
        listPlaylists(),
        selectedPlaylistId !== null ? getPlaylistTracks(selectedPlaylistId) : Promise.resolve([])
      ])
      set({
        folders,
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

    setFoldersModalOpen: (open) => set({ foldersModalOpen: open }),

    addFolderAndScan: async () => {
      if (get().isScanning) return
      set({ statusMessage: null })
      try {
        const folder = await pickMusicFolder()
        if (!folder) return

        set({
          isScanning: true,
          scanFolderName: folder.name,
          scannedCount: 0
        })

        const res = await scanSingleMusicFolder(folder, {
          skipShortClipsSec: get().skipShortClips ? 15 : 0,
          onProgress: (scanned) => set({ scannedCount: scanned })
        })

        await get().refreshLibrary()
        set({
          isScanning: false,
          scanFolderName: null,
          statusMessage:
            res.folderErrors.length > 0
              ? res.folderErrors[0]
              : `Indexed ${res.importedTracks} track${res.importedTracks === 1 ? '' : 's'} from "${folder.name}".`
        })
      } catch (err) {
        set({
          isScanning: false,
          scanFolderName: null,
          statusMessage: err instanceof Error ? err.message : 'Failed to import folder.'
        })
      }
    },

    rescanAllFolders: async () => {
      if (get().isScanning) return
      const folders = get().folders
      if (folders.length === 0) {
        await get().addFolderAndScan()
        return
      }

      set({
        isScanning: true,
        scanFolderName: folders[0].name,
        scannedCount: 0,
        statusMessage: null
      })

      try {
        const res = await scanMusicFolders(folders, {
          skipShortClipsSec: get().skipShortClips ? 15 : 0,
          onProgress: ({ folderName, scanned }) =>
            set({ scanFolderName: folderName, scannedCount: scanned })
        })

        await get().refreshLibrary()
        set({
          isScanning: false,
          scanFolderName: null,
          statusMessage:
            res.folderErrors.length > 0
              ? res.folderErrors[0]
              : `Rescanned ${folders.length} folder${folders.length === 1 ? '' : 's'} (${res.importedTracks} tracks).`
        })
      } catch (err) {
        set({
          isScanning: false,
          scanFolderName: null,
          statusMessage: err instanceof Error ? err.message : 'Folder rescan failed.'
        })
      }
    },

    removeMusicFolder: async (folderId) => {
      const playerActive = usePlayerStore.getState().activeTrack
      await removeFolder(folderId)
      if (playerActive?.folderId === folderId) {
        await usePlayerStore.getState().stopPlayback()
      }
      await get().refreshLibrary()
    },

    toggleTrackLike: async (trackId, explicitLiked) => {
      const prevTracks = get().tracks
      const prevPlaylistTracks = get().playlistTracks
      const prevActionTrack = get().actionTrack
      const prevDetailsTrack = get().detailsTrack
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
        actionTrack: state.actionTrack ? patch(state.actionTrack) : null,
        detailsTrack: state.detailsTrack ? patch(state.detailsTrack) : null
      }))
      usePlayerStore.getState().syncUpdatedTrack(patch(existing))

      try {
        const updated = await toggleTrackLike(trackId, nextLiked)
        if (likeMutationSeq.get(trackId) !== seq) return
        if (updated) {
          set((state) => ({
            tracks: state.tracks.map((t) => (t.id === updated.id ? updated : t)),
            playlistTracks: state.playlistTracks.map((t) => (t.id === updated.id ? updated : t)),
            actionTrack: state.actionTrack?.id === updated.id ? updated : state.actionTrack,
            detailsTrack: state.detailsTrack?.id === updated.id ? updated : state.detailsTrack
          }))
          usePlayerStore.getState().syncUpdatedTrack(updated)
        }
      } catch (err) {
        if (likeMutationSeq.get(trackId) === seq) {
          set({
            tracks: prevTracks,
            playlistTracks: prevPlaylistTracks,
            actionTrack: prevActionTrack,
            detailsTrack: prevDetailsTrack,
            statusMessage: err instanceof Error ? err.message : 'Failed to update liked state.'
          })
          usePlayerStore.getState().syncUpdatedTrack(existing)
        }
      }
    },

    removeTrackFromLibrary: async (trackId) => {
      if (usePlayerStore.getState().activeTrack?.id === trackId) {
        await usePlayerStore.getState().stopPlayback()
      }
      await deleteTrack(trackId)
      set((state) => ({
        tracks: state.tracks.filter((t) => t.id !== trackId),
        playlistTracks: state.playlistTracks.filter((t) => t.id !== trackId),
        actionTrack: state.actionTrack?.id === trackId ? null : state.actionTrack,
        detailsTrack: state.detailsTrack?.id === trackId ? null : state.detailsTrack
      }))
      await get().refreshLibrary()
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
    setDetailsTrack: (track) => {
      detailsInspectSeq++
      set({ detailsTrack: track })
    },
    openTrackDetails: async (track) => {
      const seq = ++detailsInspectSeq
      set({ detailsTrack: track })

      const needsInspection =
        track.fileSize === null ||
        track.codec === null ||
        track.sampleRate === null
      if (!needsInspection) return

      const enriched = await inspectTrackDetails(track)
      set((state) => ({
        tracks: state.tracks.map((t) => (t.id === enriched.id ? enriched : t)),
        playlistTracks: state.playlistTracks.map((t) => (t.id === enriched.id ? enriched : t)),
        actionTrack: state.actionTrack?.id === enriched.id ? enriched : state.actionTrack,
        detailsTrack:
          seq === detailsInspectSeq && state.detailsTrack?.id === enriched.id
            ? enriched
            : state.detailsTrack
      }))
      usePlayerStore.getState().syncUpdatedTrack(enriched)
    },
    clearStatusMessage: () => set({ statusMessage: null })
  }
})
