import { describe, expect, it } from 'vitest'
import type { MobileTrack } from '../src/shared/types'
import {
  buildSyncAuthHeaders,
  buildSyncedTrackFilename,
  createLocalTrackMatcher,
  formatBytes,
  parseManualSyncConnection,
  parseSyncLink,
  parseSyncManifest,
  resolveSyncEndpointUrl,
  resolveSyncTargetSubdir,
  sanitizeSyncPathSegment,
  type WifiSyncManifestTrack
} from '../src/shared/wifiSync'

function makeTrack(overrides: Partial<MobileTrack> = {}): MobileTrack {
  return {
    id: 1,
    folderId: 1,
    uri: 'file:///music/track.mp3',
    mediaId: null,
    filename: '01 - Track Title.mp3',
    title: 'Track Title',
    artist: 'Artist Name',
    album: 'Album Name',
    albumArtist: null,
    genre: null,
    year: 2024,
    trackNumber: 1,
    codec: 'MP3',
    bitrate: 320,
    sampleRate: 44100,
    channels: 2,
    fileSize: 8000000,
    duration: 214.5,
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
  return {
    index: 0,
    trackId: 42,
    filename: '01 - Track Title.mp3',
    format: 'mp3',
    mimeType: 'audio/mpeg',
    fileSize: 8412304,
    title: 'Track Title',
    artist: 'Artist Name',
    album: 'Album Name',
    albumArtist: 'Artist Name',
    genre: 'Synthwave',
    year: 2024,
    trackNumber: 1,
    duration: 214.5,
    hasArtwork: true,
    downloadPath: '/api/sync/v1/tracks/42/file',
    artworkPath: '/api/sync/v1/tracks/42/artwork',
    ...overrides
  }
}

describe('Wi-Fi sync URL and PIN parsing', () => {
  it('parses QR sync links with token, ephemeral ports, and omitted scheme', () => {
    expect(parseSyncLink('http://192.168.1.42:4546/sync?token=0123456789abcdef01234567')).toEqual({
      baseUrl: 'http://192.168.1.42:4546',
      token: '0123456789abcdef01234567'
    })

    expect(parseSyncLink('  192.168.1.42:51234/sync?token=abc123  ')).toEqual({
      baseUrl: 'http://192.168.1.42:51234',
      token: 'abc123'
    })

    expect(parseSyncLink('http://192.168.1.42:4546/sync?pin=4821')).toEqual({
      baseUrl: 'http://192.168.1.42:4546',
      pin: '4821'
    })
  })

  it('rejects invalid, non-HTTP, or unauthenticated URLs', () => {
    expect(parseSyncLink('')).toBeNull()
    expect(parseSyncLink('not a url')).toBeNull()
    expect(parseSyncLink('ftp://192.168.1.42:4546/sync?token=abc')).toBeNull()
    expect(parseSyncLink('http://192.168.1.42:4546/sync')).toBeNull()
    expect(parseSyncLink('http://192.168.1.42:4546/sync?pin=12')).toBeNull()
  })

  it('parses manual host + 4-digit PIN and defaults bare hosts to port 4546', () => {
    expect(parseManualSyncConnection('192.168.1.42', '0429')).toEqual({
      ok: true,
      connection: {
        baseUrl: 'http://192.168.1.42:4546',
        pin: '0429'
      }
    })

    expect(parseManualSyncConnection('http://192.168.1.42:50000/', '9876')).toEqual({
      ok: true,
      connection: {
        baseUrl: 'http://192.168.1.42:50000',
        pin: '9876'
      }
    })

    expect(parseManualSyncConnection('http://192.168.1.42:80', '1111')).toEqual({
      ok: true,
      connection: {
        baseUrl: 'http://192.168.1.42',
        pin: '1111'
      }
    })

    expect(
      parseManualSyncConnection('http://192.168.1.42:4546/sync?token=deadbeefcafe', '')
    ).toEqual({
      ok: true,
      connection: {
        baseUrl: 'http://192.168.1.42:4546',
        token: 'deadbeefcafe'
      }
    })
  })

  it('returns clear errors for invalid manual host or PIN', () => {
    expect(parseManualSyncConnection('', '1234').ok).toBe(false)
    expect(parseManualSyncConnection('192.168.1.42:4546', '123').ok).toBe(false)
    expect(parseManualSyncConnection('ftp://192.168.1.42:4546', '1234').ok).toBe(false)
  })

  it('builds auth headers and resolves endpoint URLs', () => {
    expect(buildSyncAuthHeaders({ baseUrl: 'http://192.168.1.10:4546', token: 'tok' })).toEqual({
      'X-Sync-Token': 'tok'
    })
    expect(buildSyncAuthHeaders({ baseUrl: 'http://192.168.1.10:4546', pin: '1234' })).toEqual({
      'X-Sync-Pin': '1234'
    })
    expect(resolveSyncEndpointUrl('http://192.168.1.10:4546/', 'api/sync/v1/manifest')).toBe(
      'http://192.168.1.10:4546/api/sync/v1/manifest'
    )
  })
})

describe('Wi-Fi sync manifest validation & local track matching', () => {
  it('validates v1 manifests and sorts tracks by manifest index', () => {
    const manifest = parseSyncManifest({
      protocolVersion: 1,
      sessionId: 'abc-123',
      hostName: 'DESKTOP-PC',
      sourceType: 'liked',
      playlistName: 'Liked Songs',
      description: null,
      totalTracks: 2,
      totalBytes: 2000,
      tracks: [
        makeManifestTrack({ index: 1, trackId: 102, filename: 'b.mp3' }),
        makeManifestTrack({ index: 0, trackId: 101, filename: 'a.mp3' })
      ]
    })

    expect(manifest.sourceType).toBe('liked')
    expect(manifest.tracks.map((t) => t.trackId)).toEqual([101, 102])
    expect(() => parseSyncManifest({ protocolVersion: 2, playlistName: 'X', tracks: [] })).toThrow()
    expect(() => parseSyncManifest(null)).toThrow()
  })

  it('parses sourceType "tracks" manifests and resolves shared Tracks storage subdir', () => {
    const single = parseSyncManifest({
      protocolVersion: 1,
      sessionId: 'single-1',
      hostName: 'DESKTOP-PC',
      sourceType: 'tracks',
      playlistName: 'Nightcall',
      description: null,
      totalTracks: 1,
      totalBytes: 5000,
      tracks: [makeManifestTrack({ index: 0, trackId: 7, title: 'Nightcall', filename: 'nightcall.mp3' })]
    })
    expect(single.sourceType).toBe('tracks')
    expect(single.playlistName).toBe('Nightcall')
    expect(resolveSyncTargetSubdir(single)).toBe('Tracks')

    const multi = parseSyncManifest({
      protocolVersion: 1,
      sessionId: 'multi-1',
      hostName: 'DESKTOP-PC',
      sourceType: 'tracks',
      playlistName: '',
      description: null,
      totalTracks: 2,
      totalBytes: 10000,
      tracks: [
        makeManifestTrack({ index: 0, trackId: 11, filename: 'one.mp3' }),
        makeManifestTrack({ index: 1, trackId: 12, filename: 'two.mp3' })
      ]
    })
    expect(multi.sourceType).toBe('tracks')
    expect(multi.playlistName).toBe('2 Selected Songs')
    expect(resolveSyncTargetSubdir(multi)).toBe('Tracks')
    expect(resolveSyncTargetSubdir({ sourceType: 'playlist', playlistName: 'Night: Drive' })).toBe(
      'Night_ Drive'
    )
  })

  it('matches by exact case-insensitive filename before title+artist', () => {
    const tFilename = makeTrack({
      id: 10,
      filename: '01 - track title.MP3',
      title: 'Different Title',
      artist: 'Different Artist'
    })
    const tMeta = makeTrack({
      id: 20,
      filename: 'other.mp3',
      title: 'Track Title',
      artist: 'Artist Name'
    })
    const matcher = createLocalTrackMatcher([tMeta, tFilename])

    const match = matcher.match(makeManifestTrack())
    expect(match).toEqual({ track: tFilename, matchedBy: 'filename' })
  })

  it('matches by normalized title + artist (including multi-artist normalization) within ±2s duration', () => {
    const local = makeTrack({
      id: 30,
      filename: 'local_copy.flac',
      title: 'Get Lucky  ',
      artist: 'Daft Punk, Pharrell Williams',
      duration: 248.4
    })
    const matcher = createLocalTrackMatcher([local])

    // Slash-separated ID3v2.3 artist tag matches comma-separated local artist
    const matched = matcher.match(
      makeManifestTrack({
        filename: '08 - Get Lucky.mp3',
        title: 'get lucky',
        artist: 'Daft Punk/Pharrell Williams',
        duration: 249.8
      })
    )
    expect(matched).toEqual({ track: local, matchedBy: 'title-artist' })

    // Outside ±2s tolerance does not match
    const tooFar = matcher.match(
      makeManifestTrack({
        filename: '08 - Get Lucky (Radio Edit).mp3',
        title: 'Get Lucky',
        artist: 'Daft Punk, Pharrell Williams',
        duration: 200
      })
    )
    expect(tooFar).toBeNull()

    // Missing duration (0) still matches on title + artist
    const missingDuration = matcher.match(
      makeManifestTrack({
        filename: 'missing-dur.mp3',
        title: 'Get Lucky',
        artist: 'Daft Punk, Pharrell Williams',
        duration: 0
      })
    )
    expect(missingDuration).toEqual({ track: local, matchedBy: 'title-artist' })
  })

  it('picks the closest-duration candidate when multiple local tracks share title+artist', () => {
    const radio = makeTrack({
      id: 40,
      filename: 'radio.mp3',
      title: 'Midnight',
      artist: 'M83',
      duration: 180
    })
    const extended = makeTrack({
      id: 41,
      filename: 'extended.mp3',
      title: 'Midnight',
      artist: 'M83',
      duration: 182
    })
    const matcher = createLocalTrackMatcher([radio, extended])

    const match = matcher.match(
      makeManifestTrack({
        filename: 'midnight-sync.mp3',
        title: 'Midnight',
        artist: 'M83',
        duration: 181.6
      })
    )
    expect(match?.track.id).toBe(41)
  })

  it('sanitizes sync paths, deduplicates downloaded filenames, and formats byte sizes', () => {
    expect(sanitizeSyncPathSegment('Night: Drive / Mix*?')).toBe('Night_ Drive _ Mix__')
    expect(sanitizeSyncPathSegment('..', 'Synced')).toBe('Synced')

    const used = new Set<string>()
    expect(buildSyncedTrackFilename({ trackId: 1, filename: 'Song.mp3', format: 'mp3' }, used)).toBe(
      'Song.mp3'
    )
    expect(buildSyncedTrackFilename({ trackId: 2, filename: 'song.mp3', format: 'mp3' }, used)).toBe(
      'song_2.mp3'
    )

    expect(formatBytes(0)).toBe('0 B')
    expect(formatBytes(1536)).toBe('1.5 KB')
    expect(formatBytes(5 * 1024 * 1024)).toBe('5.0 MB')
  })
})
