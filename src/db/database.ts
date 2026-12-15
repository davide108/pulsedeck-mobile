import * as SQLite from 'expo-sqlite'
import { normalizeArtistString } from '../shared/artists'
import { parseCachedPaletteJson } from '../shared/artworkPalette'
import type {
  FolderRecord,
  MobileTrack,
  PlaylistRecord,
  ResolvedThemePalette,
  TrackLyrics,
  TrackSeedInput
} from '../shared/types'

interface TrackRow {
  id: number
  folder_id: number | null
  uri: string
  media_id: string | null
  filename: string
  title: string
  artist: string
  album: string
  album_artist: string | null
  genre: string | null
  year: number | null
  track_number: number | null
  codec: string | null
  bitrate: number | null
  sample_rate: number | null
  channels: number | null
  file_size: number | null
  duration: number
  artwork_uri: string | null
  added_at: number
  liked_at: number | null
  play_count: number
  last_played_at: number | null
}

interface FolderRow {
  id: number
  uri: string
  name: string
  display_path: string
  added_at: number
  last_scanned_at: number | null
  track_count: number
}

interface PlaylistRow {
  id: number
  name: string
  track_count: number
  created_at: number
  updated_at: number
}

interface LyricsRow {
  track_id: number
  synced_lyrics: string | null
  plain_lyrics: string | null
  is_instrumental: number
  offset_ms: number
  updated_at: number
}

function toNullableNumber(value: number | null | undefined): number | null {
  if (value === null || value === undefined) return null
  const num = Number(value)
  return Number.isFinite(num) ? num : null
}

function mapTrackRow(row: TrackRow): MobileTrack {
  return {
    id: row.id,
    folderId: row.folder_id ?? null,
    uri: row.uri,
    mediaId: row.media_id,
    filename: row.filename,
    title: row.title,
    artist: row.artist,
    album: row.album,
    albumArtist: row.album_artist ?? null,
    genre: row.genre ?? null,
    year: toNullableNumber(row.year),
    trackNumber: toNullableNumber(row.track_number),
    codec: row.codec ?? null,
    bitrate: toNullableNumber(row.bitrate),
    sampleRate: toNullableNumber(row.sample_rate),
    channels: toNullableNumber(row.channels),
    fileSize: toNullableNumber(row.file_size),
    duration: Number(row.duration ?? 0),
    artworkUri: row.artwork_uri,
    addedAt: Number(row.added_at),
    isLiked: row.liked_at !== null,
    likedAt: row.liked_at,
    playCount: Number(row.play_count ?? 0),
    lastPlayedAt: row.last_played_at
  }
}

const TRACK_SELECT_COLUMNS = `id, folder_id, uri, media_id, filename, title, artist, album,
  album_artist, genre, year, track_number, codec, bitrate, sample_rate, channels, file_size,
  duration, artwork_uri, added_at, liked_at, play_count, last_played_at`

const TRACK_SELECT_COLUMNS_ALIASED = `t.id, t.folder_id, t.uri, t.media_id, t.filename, t.title, t.artist, t.album,
  t.album_artist, t.genre, t.year, t.track_number, t.codec, t.bitrate, t.sample_rate, t.channels, t.file_size,
  t.duration, t.artwork_uri, t.added_at, t.liked_at, t.play_count, t.last_played_at`

let dbPromise: Promise<SQLite.SQLiteDatabase> | null = null

async function initSchema(db: SQLite.SQLiteDatabase): Promise<void> {
  await db.execAsync(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS folders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      uri TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      display_path TEXT NOT NULL,
      added_at INTEGER NOT NULL,
      last_scanned_at INTEGER
    );

    CREATE TABLE IF NOT EXISTS tracks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      folder_id INTEGER REFERENCES folders(id) ON DELETE CASCADE,
      uri TEXT NOT NULL UNIQUE,
      media_id TEXT,
      filename TEXT NOT NULL,
      title TEXT NOT NULL,
      artist TEXT NOT NULL,
      album TEXT NOT NULL,
      album_artist TEXT,
      genre TEXT,
      year INTEGER,
      track_number INTEGER,
      codec TEXT,
      bitrate INTEGER,
      sample_rate INTEGER,
      channels INTEGER,
      file_size INTEGER,
      duration REAL NOT NULL DEFAULT 0,
      artwork_uri TEXT,
      added_at INTEGER NOT NULL,
      liked_at INTEGER,
      play_count INTEGER NOT NULL DEFAULT 0,
      last_played_at INTEGER,
      is_missing INTEGER NOT NULL DEFAULT 0
    );
  `)

  // Safe migrations for v0.1.0 / v0.1.1 installs
  const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(tracks)')
  const existingCols = new Set(columns.map((col) => col.name))
  const trackMigrations: Array<[string, string]> = [
    ['folder_id', 'INTEGER REFERENCES folders(id) ON DELETE CASCADE'],
    ['album_artist', 'TEXT'],
    ['genre', 'TEXT'],
    ['year', 'INTEGER'],
    ['track_number', 'INTEGER'],
    ['codec', 'TEXT'],
    ['bitrate', 'INTEGER'],
    ['sample_rate', 'INTEGER'],
    ['channels', 'INTEGER'],
    ['file_size', 'INTEGER']
  ]
  for (const [colName, colDef] of trackMigrations) {
    if (!existingCols.has(colName)) {
      await db.execAsync(`ALTER TABLE tracks ADD COLUMN ${colName} ${colDef};`)
    }
  }

  await db.execAsync(`
    CREATE INDEX IF NOT EXISTS idx_tracks_folder_id ON tracks(folder_id);
    CREATE INDEX IF NOT EXISTS idx_tracks_liked_at ON tracks(liked_at);
    CREATE INDEX IF NOT EXISTS idx_tracks_artist ON tracks(artist);
    CREATE INDEX IF NOT EXISTS idx_tracks_album ON tracks(album);

    CREATE TABLE IF NOT EXISTS playlists (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS playlist_tracks (
      playlist_id INTEGER NOT NULL REFERENCES playlists(id) ON DELETE CASCADE,
      track_id INTEGER NOT NULL REFERENCES tracks(id) ON DELETE CASCADE,
      position INTEGER NOT NULL,
      added_at INTEGER NOT NULL,
      PRIMARY KEY (playlist_id, track_id)
    );

    CREATE INDEX IF NOT EXISTS idx_playlist_tracks_playlist
      ON playlist_tracks(playlist_id, position);

    CREATE TABLE IF NOT EXISTS lyrics_cache (
      track_id INTEGER PRIMARY KEY REFERENCES tracks(id) ON DELETE CASCADE,
      synced_lyrics TEXT,
      plain_lyrics TEXT,
      is_instrumental INTEGER NOT NULL DEFAULT 0,
      offset_ms INTEGER NOT NULL DEFAULT 0,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS artwork_palettes (
      artwork_uri TEXT PRIMARY KEY,
      palette_json TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `)

  // Normalize legacy slash- or semicolon-separated multi-artist tags (e.g. ID3v2.3 "Artist A/Artist B")
  const legacyArtistRows = await db.getAllAsync<{
    id: number
    artist: string
    album_artist: string | null
  }>(
    `SELECT id, artist, album_artist
     FROM tracks
     WHERE artist LIKE '%/%' OR artist LIKE '%;%' OR album_artist LIKE '%/%' OR album_artist LIKE '%;%'`
  )
  for (const row of legacyArtistRows) {
    const nextArtist = normalizeArtistString(row.artist) ?? row.artist
    const nextAlbumArtist = row.album_artist
      ? normalizeArtistString(row.album_artist) ?? row.album_artist
      : null
    if (nextArtist !== row.artist || nextAlbumArtist !== row.album_artist) {
      await db.runAsync('UPDATE tracks SET artist = ?, album_artist = ? WHERE id = ?', [
        nextArtist,
        nextAlbumArtist,
        row.id
      ])
    }
  }
}

export async function getDb(): Promise<SQLite.SQLiteDatabase> {
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = await SQLite.openDatabaseAsync('pulsedeck_mobile.db')
      await initSchema(db)
      return db
    })()
  }
  return dbPromise
}

export async function listFolders(): Promise<FolderRecord[]> {
  const db = await getDb()
  const rows = await db.getAllAsync<FolderRow>(
    `SELECT f.id, f.uri, f.name, f.display_path, f.added_at, f.last_scanned_at,
            COUNT(CASE WHEN t.id IS NOT NULL AND t.is_missing = 0 THEN 1 END) AS track_count
     FROM folders f
     LEFT JOIN tracks t ON t.folder_id = f.id
     GROUP BY f.id
     ORDER BY f.added_at ASC, f.id ASC`
  )
  return rows.map((row) => ({
    id: row.id,
    uri: row.uri,
    name: row.name,
    displayPath: row.display_path,
    trackCount: Number(row.track_count ?? 0),
    addedAt: Number(row.added_at),
    lastScannedAt: row.last_scanned_at
  }))
}

export async function upsertFolder(
  uri: string,
  name: string,
  displayPath: string
): Promise<FolderRecord> {
  const db = await getDb()
  const now = Date.now()
  await db.runAsync(
    `INSERT INTO folders (uri, name, display_path, added_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(uri) DO UPDATE SET
       name = excluded.name,
       display_path = excluded.display_path`,
    uri,
    name,
    displayPath,
    now
  )
  const folders = await listFolders()
  const found = folders.find((f) => f.uri === uri)
  if (!found) {
    throw new Error('Failed to persist selected folder.')
  }
  return found
}

export async function updateFolderLastScanned(folderId: number): Promise<void> {
  const db = await getDb()
  await db.runAsync('UPDATE folders SET last_scanned_at = ? WHERE id = ?', Date.now(), folderId)
}

export async function removeFolder(folderId: number): Promise<void> {
  const db = await getDb()
  await db.runAsync('DELETE FROM folders WHERE id = ?', folderId)
}

export async function pruneMissingFolderTracks(
  folderId: number,
  seenUris: Set<string>
): Promise<void> {
  const db = await getDb()
  const existing = await db.getAllAsync<{ id: number; uri: string }>(
    'SELECT id, uri FROM tracks WHERE folder_id = ?',
    folderId
  )
  const missingIds = existing.filter((row) => !seenUris.has(row.uri)).map((row) => row.id)
  if (missingIds.length === 0) return
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const id of missingIds) {
      await txn.runAsync('DELETE FROM tracks WHERE id = ?', id)
    }
  })
}

export async function listTracks(): Promise<MobileTrack[]> {
  const db = await getDb()
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT ${TRACK_SELECT_COLUMNS}
     FROM tracks
     WHERE is_missing = 0
     ORDER BY title COLLATE NOCASE ASC, artist COLLATE NOCASE ASC`
  )
  return rows.map(mapTrackRow)
}

export async function getTrackById(trackId: number): Promise<MobileTrack | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<TrackRow>(
    `SELECT ${TRACK_SELECT_COLUMNS}
     FROM tracks
     WHERE id = ?`,
    trackId
  )
  return row ? mapTrackRow(row) : null
}

export async function getTrackByUri(uri: string): Promise<MobileTrack | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<TrackRow>(
    `SELECT ${TRACK_SELECT_COLUMNS}
     FROM tracks
     WHERE uri = ?`,
    uri
  )
  return row ? mapTrackRow(row) : null
}

export async function upsertScannedTracks(items: TrackSeedInput[]): Promise<number> {
  if (items.length === 0) return 0
  const db = await getDb()

  await db.withExclusiveTransactionAsync(async (txn) => {
    for (const item of items) {
      await txn.runAsync(
        `INSERT INTO tracks (
           folder_id, uri, media_id, filename, title, artist, album,
           album_artist, genre, year, track_number, codec, bitrate, sample_rate, channels, file_size,
           duration, artwork_uri, added_at, is_missing
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0)
         ON CONFLICT(uri) DO UPDATE SET
           folder_id = COALESCE(excluded.folder_id, tracks.folder_id),
           media_id = COALESCE(excluded.media_id, tracks.media_id),
           filename = excluded.filename,
           title = excluded.title,
           artist = excluded.artist,
           album = excluded.album,
           album_artist = COALESCE(excluded.album_artist, tracks.album_artist),
           genre = COALESCE(excluded.genre, tracks.genre),
           year = COALESCE(excluded.year, tracks.year),
           track_number = COALESCE(excluded.track_number, tracks.track_number),
           codec = COALESCE(excluded.codec, tracks.codec),
           bitrate = COALESCE(excluded.bitrate, tracks.bitrate),
           sample_rate = COALESCE(excluded.sample_rate, tracks.sample_rate),
           channels = COALESCE(excluded.channels, tracks.channels),
           file_size = COALESCE(excluded.file_size, tracks.file_size),
           duration = CASE WHEN excluded.duration > 0 THEN excluded.duration ELSE tracks.duration END,
           artwork_uri = COALESCE(excluded.artwork_uri, tracks.artwork_uri),
           is_missing = 0`,
        [
          item.folderId,
          item.uri,
          item.mediaId,
          item.filename,
          item.title,
          item.artist,
          item.album,
          item.albumArtist,
          item.genre,
          item.year,
          item.trackNumber,
          item.codec,
          item.bitrate,
          item.sampleRate,
          item.channels,
          item.fileSize,
          item.duration,
          item.artworkUri,
          item.addedAt
        ]
      )
    }
  })

  return items.length
}

export interface TrackDetailsPatch {
  title?: string
  artist?: string
  album?: string
  albumArtist?: string | null
  genre?: string | null
  year?: number | null
  trackNumber?: number | null
  codec?: string | null
  bitrate?: number | null
  sampleRate?: number | null
  channels?: number | null
  fileSize?: number | null
  duration?: number
  artworkUri?: string | null
}

export async function updateTrackDetails(
  trackId: number,
  patch: TrackDetailsPatch
): Promise<MobileTrack | null> {
  const db = await getDb()
  await db.runAsync(
    `UPDATE tracks
     SET title = COALESCE(?, title),
         artist = COALESCE(?, artist),
         album = COALESCE(?, album),
         album_artist = COALESCE(?, album_artist),
         genre = COALESCE(?, genre),
         year = COALESCE(?, year),
         track_number = COALESCE(?, track_number),
         codec = COALESCE(?, codec),
         bitrate = COALESCE(?, bitrate),
         sample_rate = COALESCE(?, sample_rate),
         channels = COALESCE(?, channels),
         file_size = COALESCE(?, file_size),
         duration = CASE WHEN ? > 0 AND duration <= 0 THEN ? ELSE duration END,
         artwork_uri = COALESCE(artwork_uri, ?)
     WHERE id = ?`,
    patch.title ?? null,
    patch.artist ?? null,
    patch.album ?? null,
    patch.albumArtist ?? null,
    patch.genre ?? null,
    patch.year ?? null,
    patch.trackNumber ?? null,
    patch.codec ?? null,
    patch.bitrate ?? null,
    patch.sampleRate ?? null,
    patch.channels ?? null,
    patch.fileSize ?? null,
    patch.duration ?? 0,
    patch.duration ?? 0,
    patch.artworkUri ?? null,
    trackId
  )
  return getTrackById(trackId)
}

export async function updateTrackDuration(trackId: number, durationSec: number): Promise<void> {
  if (!Number.isFinite(durationSec) || durationSec <= 0) return
  const db = await getDb()
  await db.runAsync('UPDATE tracks SET duration = ? WHERE id = ? AND duration <= 0', durationSec, trackId)
}

export async function toggleTrackLike(
  trackId: number,
  explicitLiked?: boolean
): Promise<MobileTrack | null> {
  const db = await getDb()
  const existing = await getTrackById(trackId)
  if (!existing) return null

  const nextLiked = explicitLiked !== undefined ? explicitLiked : !existing.isLiked
  const nextLikedAt = nextLiked ? (existing.likedAt ?? Date.now()) : null

  await db.runAsync('UPDATE tracks SET liked_at = ? WHERE id = ?', nextLikedAt, trackId)
  return getTrackById(trackId)
}

export async function recordTrackPlay(trackId: number): Promise<MobileTrack | null> {
  const db = await getDb()
  const now = Date.now()
  await db.runAsync(
    'UPDATE tracks SET play_count = play_count + 1, last_played_at = ? WHERE id = ?',
    now,
    trackId
  )
  return getTrackById(trackId)
}

export async function deleteTrack(trackId: number): Promise<void> {
  const db = await getDb()
  await db.runAsync('DELETE FROM tracks WHERE id = ?', trackId)
}

export async function listPlaylists(): Promise<PlaylistRecord[]> {
  const db = await getDb()
  const rows = await db.getAllAsync<PlaylistRow>(
    `SELECT p.id, p.name, p.created_at, p.updated_at,
            COUNT(pt.track_id) AS track_count
     FROM playlists p
     LEFT JOIN playlist_tracks pt ON pt.playlist_id = p.id
     LEFT JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
     GROUP BY p.id
     ORDER BY p.updated_at DESC, p.id DESC`
  )

  const artRows = await db.getAllAsync<{ playlist_id: number; artwork_uri: string }>(
    `SELECT pt.playlist_id, t.artwork_uri
     FROM playlist_tracks pt
     INNER JOIN tracks t ON t.id = pt.track_id AND t.is_missing = 0
     WHERE t.artwork_uri IS NOT NULL AND t.artwork_uri != ''
     ORDER BY pt.playlist_id ASC, pt.position ASC, pt.added_at ASC`
  )

  const artworkByPlaylist = new Map<number, string[]>()
  for (const row of artRows) {
    let list = artworkByPlaylist.get(row.playlist_id)
    if (!list) {
      list = []
      artworkByPlaylist.set(row.playlist_id, list)
    }
    if (list.length < 4 && !list.includes(row.artwork_uri)) {
      list.push(row.artwork_uri)
    }
  }

  return rows.map((row) => ({
    id: row.id,
    name: row.name,
    trackCount: Number(row.track_count ?? 0),
    artworkUris: artworkByPlaylist.get(row.id) ?? [],
    createdAt: Number(row.created_at),
    updatedAt: Number(row.updated_at)
  }))
}

export async function createPlaylist(name: string): Promise<PlaylistRecord> {
  const db = await getDb()
  const cleanName = name.trim() || 'Untitled Playlist'
  const now = Date.now()
  const result = await db.runAsync(
    'INSERT INTO playlists (name, created_at, updated_at) VALUES (?, ?, ?)',
    cleanName,
    now,
    now
  )
  return {
    id: Number(result.lastInsertRowId),
    name: cleanName,
    trackCount: 0,
    artworkUris: [],
    createdAt: now,
    updatedAt: now
  }
}

export async function renamePlaylist(playlistId: number, name: string): Promise<void> {
  const db = await getDb()
  const cleanName = name.trim()
  if (!cleanName) return
  await db.runAsync(
    'UPDATE playlists SET name = ?, updated_at = ? WHERE id = ?',
    cleanName,
    Date.now(),
    playlistId
  )
}

export async function deletePlaylist(playlistId: number): Promise<void> {
  const db = await getDb()
  await db.runAsync('DELETE FROM playlists WHERE id = ?', playlistId)
}

export async function getPlaylistTracks(playlistId: number): Promise<MobileTrack[]> {
  const db = await getDb()
  const rows = await db.getAllAsync<TrackRow>(
    `SELECT ${TRACK_SELECT_COLUMNS_ALIASED}
     FROM tracks t
     INNER JOIN playlist_tracks pt ON pt.track_id = t.id
     WHERE pt.playlist_id = ? AND t.is_missing = 0
     ORDER BY pt.position ASC, pt.added_at ASC`,
    playlistId
  )
  return rows.map(mapTrackRow)
}

export async function addTrackToPlaylist(playlistId: number, trackId: number): Promise<void> {
  const db = await getDb()
  const now = Date.now()
  const maxPos = await db.getFirstAsync<{ max_pos: number | null }>(
    'SELECT MAX(position) AS max_pos FROM playlist_tracks WHERE playlist_id = ?',
    playlistId
  )
  const nextPos = (maxPos?.max_pos ?? -1) + 1
  await db.runAsync(
    `INSERT OR IGNORE INTO playlist_tracks (playlist_id, track_id, position, added_at)
     VALUES (?, ?, ?, ?)`,
    playlistId,
    trackId,
    nextPos,
    now
  )
  await db.runAsync('UPDATE playlists SET updated_at = ? WHERE id = ?', now, playlistId)
}

export async function removeTrackFromPlaylist(playlistId: number, trackId: number): Promise<void> {
  const db = await getDb()
  await db.runAsync(
    'DELETE FROM playlist_tracks WHERE playlist_id = ? AND track_id = ?',
    playlistId,
    trackId
  )
  await db.runAsync('UPDATE playlists SET updated_at = ? WHERE id = ?', Date.now(), playlistId)
}

export async function setPlaylistTracksInOrder(
  playlistId: number,
  orderedTrackIds: number[]
): Promise<void> {
  const seen = new Set<number>()
  const uniqueIds: number[] = []
  for (const id of orderedTrackIds) {
    if (!seen.has(id)) {
      seen.add(id)
      uniqueIds.push(id)
    }
  }

  const db = await getDb()
  const now = Date.now()
  await db.withExclusiveTransactionAsync(async (txn) => {
    await txn.runAsync('DELETE FROM playlist_tracks WHERE playlist_id = ?', playlistId)
    for (let i = 0; i < uniqueIds.length; i++) {
      await txn.runAsync(
        `INSERT INTO playlist_tracks (playlist_id, track_id, position, added_at)
         VALUES (?, ?, ?, ?)`,
        playlistId,
        uniqueIds[i],
        i,
        now + i
      )
    }
    await txn.runAsync('UPDATE playlists SET updated_at = ? WHERE id = ?', now, playlistId)
  })
}

export async function markTracksLiked(orderedTrackIds: number[]): Promise<void> {
  const seen = new Set<number>()
  const uniqueIds: number[] = []
  for (const id of orderedTrackIds) {
    if (!seen.has(id)) {
      seen.add(id)
      uniqueIds.push(id)
    }
  }
  if (uniqueIds.length === 0) return

  const db = await getDb()
  const now = Date.now()
  await db.withExclusiveTransactionAsync(async (txn) => {
    for (let i = 0; i < uniqueIds.length; i++) {
      await txn.runAsync(
        'UPDATE tracks SET liked_at = COALESCE(liked_at, ?) WHERE id = ?',
        now + (uniqueIds.length - i),
        uniqueIds[i]
      )
    }
  })
}

export async function getCachedLyrics(trackId: number): Promise<TrackLyrics | null> {
  const db = await getDb()
  const row = await db.getFirstAsync<LyricsRow>(
    `SELECT track_id, synced_lyrics, plain_lyrics, is_instrumental, offset_ms, updated_at
     FROM lyrics_cache
     WHERE track_id = ?`,
    trackId
  )
  if (!row) return null
  return {
    trackId: row.track_id,
    syncedLyrics: row.synced_lyrics,
    plainLyrics: row.plain_lyrics,
    isInstrumental: row.is_instrumental === 1,
    offsetMs: Number(row.offset_ms ?? 0),
    updatedAt: Number(row.updated_at)
  }
}

export async function saveCachedLyrics(lyrics: TrackLyrics): Promise<void> {
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO lyrics_cache (track_id, synced_lyrics, plain_lyrics, is_instrumental, offset_ms, updated_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(track_id) DO UPDATE SET
       synced_lyrics = excluded.synced_lyrics,
       plain_lyrics = excluded.plain_lyrics,
       is_instrumental = excluded.is_instrumental,
       offset_ms = excluded.offset_ms,
       updated_at = excluded.updated_at`,
    lyrics.trackId,
    lyrics.syncedLyrics,
    lyrics.plainLyrics,
    lyrics.isInstrumental ? 1 : 0,
    lyrics.offsetMs,
    lyrics.updatedAt
  )
}

export async function updateLyricsOffset(trackId: number, offsetMs: number): Promise<void> {
  const db = await getDb()
  await db.runAsync(
    'UPDATE lyrics_cache SET offset_ms = ?, updated_at = ? WHERE track_id = ?',
    offsetMs,
    Date.now(),
    trackId
  )
}

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await getDb()
  const row = await db.getFirstAsync<{ value_json: string }>(
    'SELECT value_json FROM settings WHERE key = ?',
    key
  )
  if (!row) return fallback
  try {
    return JSON.parse(row.value_json) as T
  } catch {
    return fallback
  }
}

export async function setSetting<T>(key: string, value: T): Promise<void> {
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO settings (key, value_json) VALUES (?, ?)
     ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
    key,
    JSON.stringify(value)
  )
}

export async function getCachedArtworkPalette(
  artworkUri: string
): Promise<ResolvedThemePalette | null> {
  if (!artworkUri) return null
  const db = await getDb()
  const row = await db.getFirstAsync<{ palette_json: string }>(
    'SELECT palette_json FROM artwork_palettes WHERE artwork_uri = ?',
    artworkUri
  )
  if (!row) return null
  return parseCachedPaletteJson(row.palette_json)
}

export async function saveCachedArtworkPalette(
  artworkUri: string,
  palette: ResolvedThemePalette
): Promise<void> {
  if (!artworkUri) return
  const db = await getDb()
  await db.runAsync(
    `INSERT INTO artwork_palettes (artwork_uri, palette_json, updated_at)
     VALUES (?, ?, ?)
     ON CONFLICT(artwork_uri) DO UPDATE SET
       palette_json = excluded.palette_json,
       updated_at = excluded.updated_at`,
    artworkUri,
    JSON.stringify(palette),
    Date.now()
  )
}
