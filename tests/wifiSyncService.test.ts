import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { MobileTrack, TrackSeedInput } from '../src/shared/types'
import type { WifiSyncConnection, WifiSyncManifest, WifiSyncManifestTrack } from '../src/shared/wifiSync'

const createdDirs: string[][] = []
const downloadCalls: Array<{ url: string; destUri: string }> = []

vi.mock('react-native', () => ({
  Platform: {
    OS: 'android',
    constants: { Model: 'Pixel 8 Pro' }
  }
}))

vi.mock('expo-file-system', () => {
  class MockDirectory {
    uri: string
    parts: string[]
    constructor(...args: Array<string | { uri: string }>) {
      this.parts = args.map((a) => (typeof a === 'string' ? a : a.uri))
      this.uri = this.parts.join('/')
    }
    create() {
      createdDirs.push(this.parts)
    }
  }

  class MockFile {
    uri: string
    size = 4_000_000
    exists = true
    constructor(dir: MockDirectory | string, name: string) {
      const base = typeof dir === 'string' ? dir : dir.uri
      this.uri = `${base}/${name}`
    }
    delete() {
      this.exists = false
    }
    static async downloadFileAsync(url: string, dest: MockFile) {
      downloadCalls.push({ url, destUri: dest.uri })
      return dest
    }
  }

  return {
    Directory: MockDirectory,
    File: MockFile,
    Paths: { document: 'file:///app-docs' }
  }
})

const dbMocks = vi.hoisted(() => ({
  listTracks: vi.fn<() => Promise<MobileTrack[]>>(),
  upsertScannedTracks: vi.fn<(items: TrackSeedInput[]) => Promise<number>>(),
  getTrackByUri: vi.fn<(uri: string) => Promise<MobileTrack | null>>(),
  createPlaylist: vi.fn<(name: string) => Promise<{ id: number; name: string; trackCount: number; createdAt: number; updatedAt: number }>>(),
  setPlaylistTracksInOrder: vi.fn<(playlistId: number, ids: number[]) => Promise<void>>(),
  markTracksLiked: vi.fn<(ids: number[]) => Promise<void>>()
}))

vi.mock('../src/db/database', () => dbMocks)

const artworkMocks = vi.hoisted(() => ({
  saveArtworkBytes: vi.fn<() => Promise<string | null>>()
}))

vi.mock('../src/services/artworkCache', () => artworkMocks)

const refreshLibraryMock = vi.hoisted(() => vi.fn<() => Promise<void>>())

vi.mock('../src/store/useLibraryStore', () => ({
  useLibraryStore: {
    getState: () => ({
      refreshLibrary: refreshLibraryMock
    })
  }
}))

import { executeWifiPlaylistSync } from '../src/services/wifiSyncService'

function makeLocalTrack(overrides: Partial<MobileTrack> = {}): MobileTrack {
  return {
    id: 100,
    folderId: null,
    uri: 'file:///music/existing.mp3',
    mediaId: null,
    filename: 'existing.mp3',
    title: 'Existing Song',
    artist: 'Existing Artist',
    album: 'Local Library',
    albumArtist: null,
    genre: null,
    year: 2024,
    trackNumber: 1,
    codec: 'MP3',
    bitrate: 320,
    sampleRate: 44100,
    channels: 2,
    fileSize: 4_000_000,
    duration: 180,
    artworkUri: null,
    addedAt: 1000,
    isLiked: false,
    likedAt: null,
    playCount: 0,
    lastPlayedAt: null,
    ...overrides
  }
}

function makeManifestTrack(overrides: Partial<WifiSyncManifestTrack> = {}): WifiSyncManifestTrack {
  const id = overrides.trackId ?? 1
  return {
    index: 0,
    trackId: id,
    filename: `track-${id}.mp3`,
    format: 'mp3',
    mimeType: 'audio/mpeg',
    fileSize: 4_000_000,
    title: `Track ${id}`,
    artist: `Artist ${id}`,
    album: 'Album',
    albumArtist: null,
    genre: 'Electronic',
    year: 2025,
    trackNumber: 1,
    duration: 200,
    hasArtwork: true,
    downloadPath: `/api/sync/v1/tracks/${id}/file`,
    artworkPath: `/api/sync/v1/tracks/${id}/artwork`,
    ...overrides
  }
}

const connection: WifiSyncConnection = {
  baseUrl: 'http://192.168.1.42:4546',
  token: 'test-token-1234'
}

describe('executeWifiPlaylistSync', () => {
  let nextTrackId: number
  let persistedByUri: Map<string, MobileTrack>
  let fetchMock: ReturnType<typeof vi.fn>

  beforeEach(() => {
    vi.clearAllMocks()
    createdDirs.length = 0
    downloadCalls.length = 0
    nextTrackId = 200
    persistedByUri = new Map()

    dbMocks.listTracks.mockResolvedValue([])
    dbMocks.upsertScannedTracks.mockImplementation(async (seeds) => {
      for (const seed of seeds) {
        const track = makeLocalTrack({
          id: nextTrackId++,
          uri: seed.uri,
          filename: seed.filename,
          title: seed.title,
          artist: seed.artist,
          album: seed.album,
          duration: seed.duration,
          artworkUri: seed.artworkUri
        })
        persistedByUri.set(seed.uri, track)
      }
      return seeds.length
    })
    dbMocks.getTrackByUri.mockImplementation(async (uri) => persistedByUri.get(uri) ?? null)
    dbMocks.createPlaylist.mockImplementation(async (name) => ({
      id: 77,
      name,
      trackCount: 0,
      createdAt: Date.now(),
      updatedAt: Date.now()
    }))
    dbMocks.setPlaylistTracksInOrder.mockResolvedValue()
    dbMocks.markTracksLiked.mockResolvedValue()
    artworkMocks.saveArtworkBytes.mockResolvedValue('file:///app-docs/artwork-cache/cover.jpg')
    refreshLibraryMock.mockResolvedValue()

    fetchMock = vi.fn(async (input: string) => {
      if (input.endsWith('/artwork')) {
        return {
          ok: true,
          headers: { get: () => 'image/jpeg' },
          arrayBuffer: async () => new Uint8Array([0xff, 0xd8, 0xff]).buffer
        }
      }
      return {
        ok: true,
        json: async () => ({ ok: true })
      }
    })
    vi.stubGlobal('fetch', fetchMock)
  })

  it('imports a single track (sourceType: "tracks") into synced-music/Tracks without creating a playlist', async () => {
    const manifest: WifiSyncManifest = {
      protocolVersion: 1,
      sessionId: 'sess-single',
      hostName: 'DESKTOP-PC',
      sourceType: 'tracks',
      playlistName: 'Nightcall',
      description: null,
      totalTracks: 1,
      totalBytes: 4_000_000,
      tracks: [
        makeManifestTrack({
          index: 0,
          trackId: 42,
          filename: 'Nightcall.mp3',
          title: 'Nightcall',
          artist: 'Kavinsky'
        })
      ]
    }

    const summary = await executeWifiPlaylistSync(connection, manifest)

    expect(summary).toEqual({
      playlistId: null,
      playlistName: 'Nightcall',
      sourceType: 'tracks',
      totalTracks: 1,
      matchedCount: 0,
      downloadedCount: 1,
      skippedCount: 0,
      failedTracks: [],
      notifiedPc: true
    })

    // Uses shared Tracks directory instead of per-song subfolder
    expect(createdDirs).toEqual([['file:///app-docs', 'synced-music', 'Tracks']])
    expect(downloadCalls).toEqual([
      {
        url: 'http://192.168.1.42:4546/api/sync/v1/tracks/42/file',
        destUri: 'file:///app-docs/synced-music/Tracks/Nightcall.mp3'
      }
    ])

    // Indexed in SQLite and library refreshed
    expect(dbMocks.upsertScannedTracks).toHaveBeenCalledTimes(1)
    expect(refreshLibraryMock).toHaveBeenCalledTimes(1)

    // No playlist created or updated, and not marked liked
    expect(dbMocks.createPlaylist).not.toHaveBeenCalled()
    expect(dbMocks.setPlaylistTracksInOrder).not.toHaveBeenCalled()
    expect(dbMocks.markTracksLiked).not.toHaveBeenCalled()

    // POST /api/sync/v1/complete was sent
    const completeCall = fetchMock.mock.calls.find(
      ([url]) => url === 'http://192.168.1.42:4546/api/sync/v1/complete'
    )
    expect(completeCall).toBeDefined()
    expect(completeCall?.[1]).toMatchObject({
      method: 'POST',
      headers: expect.objectContaining({
        'X-Sync-Token': 'test-token-1234',
        'Content-Type': 'application/json'
      })
    })
    expect(JSON.parse(completeCall?.[1].body as string)).toEqual({
      matchedCount: 0,
      downloadedCount: 1,
      skippedCount: 0,
      deviceName: 'Pixel 8 Pro'
    })
  })

  it('imports multiple tracks (sourceType: "tracks") with local matching + downloads, sends complete, and creates no playlist', async () => {
    const existing = makeLocalTrack({
      id: 55,
      filename: 'already-here.mp3',
      title: 'Already Here',
      artist: 'Daft Punk'
    })
    dbMocks.listTracks.mockResolvedValue([existing])

    const manifest: WifiSyncManifest = {
      protocolVersion: 1,
      sessionId: 'sess-multi',
      hostName: 'DESKTOP-PC',
      sourceType: 'tracks',
      playlistName: '3 Selected Songs',
      description: null,
      totalTracks: 3,
      totalBytes: 12_000_000,
      tracks: [
        makeManifestTrack({
          index: 0,
          trackId: 10,
          filename: 'already-here.mp3',
          title: 'Already Here',
          artist: 'Daft Punk'
        }),
        makeManifestTrack({
          index: 1,
          trackId: 11,
          filename: 'new-one.mp3',
          title: 'New One',
          artist: 'Justice'
        }),
        makeManifestTrack({
          index: 2,
          trackId: 12,
          filename: 'new-two.mp3',
          title: 'New Two',
          artist: 'Gesaffelstein'
        })
      ]
    }

    const summary = await executeWifiPlaylistSync(connection, manifest)

    expect(summary).toEqual({
      playlistId: null,
      playlistName: '3 Selected Songs',
      sourceType: 'tracks',
      totalTracks: 3,
      matchedCount: 1,
      downloadedCount: 2,
      skippedCount: 0,
      failedTracks: [],
      notifiedPc: true
    })

    expect(createdDirs).toEqual([['file:///app-docs', 'synced-music', 'Tracks']])
    expect(downloadCalls).toHaveLength(2)
    expect(downloadCalls.map((c) => c.destUri)).toEqual([
      'file:///app-docs/synced-music/Tracks/new-one.mp3',
      'file:///app-docs/synced-music/Tracks/new-two.mp3'
    ])
    expect(dbMocks.upsertScannedTracks).toHaveBeenCalledTimes(2)
    expect(dbMocks.createPlaylist).not.toHaveBeenCalled()
    expect(dbMocks.setPlaylistTracksInOrder).not.toHaveBeenCalled()
    expect(dbMocks.markTracksLiked).not.toHaveBeenCalled()

    const completeCall = fetchMock.mock.calls.find(
      ([url]) => url === 'http://192.168.1.42:4546/api/sync/v1/complete'
    )
    expect(completeCall).toBeDefined()
    expect(JSON.parse(completeCall?.[1].body as string)).toEqual({
      matchedCount: 1,
      downloadedCount: 2,
      skippedCount: 0,
      deviceName: 'Pixel 8 Pro'
    })
  })

  it('preserves playlist creation and liked marking for sourceType "playlist" and "liked"', async () => {
    const playlistManifest: WifiSyncManifest = {
      protocolVersion: 1,
      sessionId: 'sess-pl',
      hostName: 'DESKTOP-PC',
      sourceType: 'playlist',
      playlistName: 'Night Drive',
      description: null,
      totalTracks: 1,
      totalBytes: 4_000_000,
      tracks: [makeManifestTrack({ index: 0, trackId: 1, filename: 'drive.mp3' })]
    }

    const plSummary = await executeWifiPlaylistSync(connection, playlistManifest)
    expect(plSummary.playlistId).toBe(77)
    expect(createdDirs[0]).toEqual(['file:///app-docs', 'synced-music', 'Night Drive'])
    expect(dbMocks.createPlaylist).toHaveBeenCalledWith('Night Drive')
    expect(dbMocks.setPlaylistTracksInOrder).toHaveBeenCalledWith(77, [200])
    expect(dbMocks.markTracksLiked).not.toHaveBeenCalled()

    vi.clearAllMocks()
    const likedManifest: WifiSyncManifest = {
      protocolVersion: 1,
      sessionId: 'sess-liked',
      hostName: 'DESKTOP-PC',
      sourceType: 'liked',
      playlistName: 'Liked Songs',
      description: null,
      totalTracks: 1,
      totalBytes: 4_000_000,
      tracks: [makeManifestTrack({ index: 0, trackId: 2, filename: 'fav.mp3' })]
    }

    const likedSummary = await executeWifiPlaylistSync(connection, likedManifest)
    expect(likedSummary.playlistId).toBe(77)
    expect(dbMocks.createPlaylist).toHaveBeenCalledWith('Liked Songs')
    expect(dbMocks.setPlaylistTracksInOrder).toHaveBeenCalledWith(77, [201])
    expect(dbMocks.markTracksLiked).toHaveBeenCalledWith([201])
  })
})
