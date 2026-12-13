import { normalizeArtistKey, parseArtistList } from './artists'
import type { MobileTrack } from './types'

export const DEFAULT_WIFI_SYNC_PORT = 4546

export interface WifiSyncConnection {
  baseUrl: string
  token?: string
  pin?: string
}

export interface WifiSyncManifestTrack {
  index: number
  trackId: number
  filename: string
  format: string
  mimeType: string
  fileSize: number
  title: string
  artist: string
  album: string
  albumArtist: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  duration: number
  hasArtwork: boolean
  downloadPath: string
  artworkPath: string | null
}

export type WifiSyncSourceType = 'playlist' | 'liked' | 'tracks'

export interface WifiSyncManifest {
  protocolVersion: number
  sessionId: string
  hostName: string
  sourceType: WifiSyncSourceType
  playlistName: string
  description: string | null
  totalTracks: number
  totalBytes: number
  tracks: WifiSyncManifestTrack[]
}

export interface WifiSyncCompletePayload {
  matchedCount: number
  downloadedCount: number
  skippedCount: number
  deviceName: string
}

export interface LocalTrackMatch {
  track: MobileTrack
  matchedBy: 'filename' | 'title-artist'
}

const PIN_RE = /^\d{4}$/
const SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//

/**
 * Parses a QR sync URL or pasted `/sync?token=...` link into a connection object.
 */
export function parseSyncLink(rawInput: string): WifiSyncConnection | null {
  const trimmed = rawInput.trim()
  if (!trimmed) return null

  let candidate = trimmed
  if (!SCHEME_RE.test(candidate)) {
    if (!candidate.includes('.') && !candidate.includes(':') && !/^localhost\b/i.test(candidate)) {
      return null
    }
    candidate = `http://${candidate}`
  }

  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return null
  }

  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return null
  }
  if (!url.hostname) {
    return null
  }

  const token = url.searchParams.get('token')?.trim() || undefined
  const rawPin = url.searchParams.get('pin')?.trim() || undefined
  const pin = rawPin && PIN_RE.test(rawPin) ? rawPin : undefined

  if (!token && !pin) {
    return null
  }

  const baseUrl = `${url.protocol}//${url.host}`
  return {
    baseUrl,
    ...(token ? { token } : {}),
    ...(pin ? { pin } : {})
  }
}

/**
 * Parses manual Host Address + 4-digit PIN inputs (or a pasted `/sync?token=...` link in the Host field).
 */
export function parseManualSyncConnection(
  rawHost: string,
  rawPin: string
): { ok: true; connection: WifiSyncConnection } | { ok: false; error: string } {
  const trimmedHost = rawHost.trim()
  const linked = parseSyncLink(trimmedHost)
  if (linked) {
    return { ok: true, connection: linked }
  }

  if (!trimmedHost) {
    return { ok: false, error: 'Enter the PC host address (e.g. 192.168.1.42:4546).' }
  }

  const candidate = SCHEME_RE.test(trimmedHost) ? trimmedHost : `http://${trimmedHost}`
  let url: URL
  try {
    url = new URL(candidate)
  } catch {
    return { ok: false, error: 'Invalid host address. Example: http://192.168.1.42:4546' }
  }

  if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) {
    return { ok: false, error: 'Host address must use http:// or https:// and a valid IP/host.' }
  }

  const cleanPin = rawPin.replace(/[\s-]+/g, '').trim()
  if (!PIN_RE.test(cleanPin)) {
    return { ok: false, error: 'Enter the 4-digit PIN shown on your PC.' }
  }

  let hostPart = url.host
  if (!url.port && url.protocol === 'http:' && !/:80(\/|$|\?)/.test(trimmedHost)) {
    hostPart = `${url.hostname}:${DEFAULT_WIFI_SYNC_PORT}`
  }

  return {
    ok: true,
    connection: {
      baseUrl: `${url.protocol}//${hostPart}`,
      pin: cleanPin
    }
  }
}

export function buildSyncAuthHeaders(connection: WifiSyncConnection): Record<string, string> {
  if (connection.token) {
    return { 'X-Sync-Token': connection.token }
  }
  if (connection.pin) {
    return { 'X-Sync-Pin': connection.pin }
  }
  return {}
}

export function resolveSyncEndpointUrl(baseUrl: string, endpointPath: string): string {
  const cleanBase = baseUrl.replace(/\/+$/, '')
  const cleanPath = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`
  return `${cleanBase}${cleanPath}`
}

function asOptionalString(value: unknown): string | null {
  if (typeof value !== 'string') return null
  const trimmed = value.trim()
  return trimmed.length > 0 ? trimmed : null
}

function asNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

function asOptionalPositiveInt(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? Math.trunc(value)
    : null
}

/**
 * Validates and normalizes a `/api/sync/v1/manifest` response payload.
 */
export function parseSyncManifest(raw: unknown): WifiSyncManifest {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid sync manifest response from PC.')
  }

  const obj = raw as Record<string, unknown>
  if (obj.protocolVersion !== 1) {
    throw new Error(`Unsupported Wi-Fi sync protocol version: ${String(obj.protocolVersion)}`)
  }
  const sourceType: WifiSyncSourceType =
    obj.sourceType === 'liked'
      ? 'liked'
      : obj.sourceType === 'tracks'
        ? 'tracks'
        : 'playlist'

  if (!Array.isArray(obj.tracks) || (sourceType !== 'tracks' && typeof obj.playlistName !== 'string')) {
    throw new Error('Sync manifest is missing playlist details or track list.')
  }

  const tracks: WifiSyncManifestTrack[] = []
  for (let i = 0; i < obj.tracks.length; i++) {
    const item = obj.tracks[i]
    if (!item || typeof item !== 'object') {
      throw new Error(`Invalid track entry at index ${i} in sync manifest.`)
    }
    const t = item as Record<string, unknown>
    if (
      typeof t.trackId !== 'number' ||
      !Number.isFinite(t.trackId) ||
      typeof t.filename !== 'string' ||
      !t.filename.trim() ||
      typeof t.downloadPath !== 'string' ||
      !t.downloadPath.trim()
    ) {
      throw new Error(`Track entry at index ${i} is missing required fields.`)
    }

    tracks.push({
      index: typeof t.index === 'number' && Number.isFinite(t.index) ? t.index : i,
      trackId: t.trackId,
      filename: t.filename.trim(),
      format: typeof t.format === 'string' && t.format.trim() ? t.format.trim() : 'mp3',
      mimeType:
        typeof t.mimeType === 'string' && t.mimeType.trim() ? t.mimeType.trim() : 'audio/mpeg',
      fileSize: Math.max(0, asNumber(t.fileSize, 0)),
      title: asOptionalString(t.title) ?? t.filename.trim(),
      artist: asOptionalString(t.artist) ?? 'Unknown Artist',
      album: asOptionalString(t.album) ?? 'Local Library',
      albumArtist: asOptionalString(t.albumArtist),
      genre: asOptionalString(t.genre),
      year: asOptionalPositiveInt(t.year),
      trackNumber: asOptionalPositiveInt(t.trackNumber),
      duration: Math.max(0, asNumber(t.duration, 0)),
      hasArtwork: Boolean(t.hasArtwork),
      downloadPath: t.downloadPath.trim(),
      artworkPath: asOptionalString(t.artworkPath)
    })
  }

  tracks.sort((a, b) => a.index - b.index)

  const totalBytes =
    typeof obj.totalBytes === 'number' && Number.isFinite(obj.totalBytes) && obj.totalBytes >= 0
      ? obj.totalBytes
      : tracks.reduce((sum, item) => sum + item.fileSize, 0)

  const rawPlaylistName = asOptionalString(obj.playlistName)
  const fallbackName =
    sourceType === 'tracks'
      ? tracks.length === 1
        ? tracks[0].title
        : `${tracks.length} Selected Songs`
      : 'Synced Playlist'

  return {
    protocolVersion: 1,
    sessionId: typeof obj.sessionId === 'string' ? obj.sessionId : '',
    hostName: asOptionalString(obj.hostName) ?? 'Desktop PC',
    sourceType,
    playlistName: rawPlaylistName ?? fallbackName,
    description: asOptionalString(obj.description),
    totalTracks:
      typeof obj.totalTracks === 'number' && Number.isFinite(obj.totalTracks)
        ? obj.totalTracks
        : tracks.length,
    totalBytes,
    tracks
  }
}

export function normalizeFilenameKey(filename: string): string {
  const parts = filename.split(/[/\\]/)
  const base = parts[parts.length - 1] ?? filename
  return base.normalize('NFKC').trim().toLocaleLowerCase()
}

export function normalizeMetadataKey(value: string | null | undefined): string {
  return (value ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toLocaleLowerCase()
}

export function normalizeArtistMatchKey(artist: string | null | undefined): string {
  return parseArtistList(artist).map(normalizeArtistKey).join(', ')
}

function buildTitleArtistKey(title: string | null | undefined, artist: string | null | undefined): string | null {
  const titleKey = normalizeMetadataKey(title)
  const artistKey = normalizeArtistMatchKey(artist)
  if (!titleKey || !artistKey || artistKey === 'unknown artist') {
    return null
  }
  return `${titleKey}\u0000${artistKey}`
}

function pickClosestDurationCandidate(
  candidates: readonly MobileTrack[],
  targetDuration: number
): MobileTrack {
  if (candidates.length === 1 || targetDuration <= 0) {
    return candidates[0]
  }
  let best = candidates[0]
  let bestDiff = best.duration > 0 ? Math.abs(best.duration - targetDuration) : Number.POSITIVE_INFINITY
  for (let i = 1; i < candidates.length; i++) {
    const candidate = candidates[i]
    const diff =
      candidate.duration > 0 ? Math.abs(candidate.duration - targetDuration) : Number.POSITIVE_INFINITY
    if (diff < bestDiff) {
      best = candidate
      bestDiff = diff
    }
  }
  return best
}

export interface LocalTrackMatcher {
  add: (track: MobileTrack) => void
  match: (
    item: Pick<WifiSyncManifestTrack, 'filename' | 'title' | 'artist' | 'duration'>
  ) => LocalTrackMatch | null
}

/**
 * Builds an index of existing local tracks to match incoming manifest tracks by exact normalized
 * filename first, then normalized title + artist (within ±2s duration when both durations exist).
 */
export function createLocalTrackMatcher(initialTracks: readonly MobileTrack[]): LocalTrackMatcher {
  const byFilename = new Map<string, MobileTrack[]>()
  const byTitleArtist = new Map<string, MobileTrack[]>()

  const add = (track: MobileTrack) => {
    const fileKey = normalizeFilenameKey(track.filename)
    if (fileKey) {
      const list = byFilename.get(fileKey)
      if (list) list.push(track)
      else byFilename.set(fileKey, [track])
    }

    const taKey = buildTitleArtistKey(track.title, track.artist)
    if (taKey) {
      const list = byTitleArtist.get(taKey)
      if (list) list.push(track)
      else byTitleArtist.set(taKey, [track])
    }
  }

  for (const track of initialTracks) {
    add(track)
  }

  const match = (
    item: Pick<WifiSyncManifestTrack, 'filename' | 'title' | 'artist' | 'duration'>
  ): LocalTrackMatch | null => {
    const fileKey = normalizeFilenameKey(item.filename)
    if (fileKey) {
      const fileCandidates = byFilename.get(fileKey)
      if (fileCandidates && fileCandidates.length > 0) {
        return {
          track: pickClosestDurationCandidate(fileCandidates, item.duration),
          matchedBy: 'filename'
        }
      }
    }

    const taKey = buildTitleArtistKey(item.title, item.artist)
    if (taKey) {
      const taCandidates = byTitleArtist.get(taKey)
      if (taCandidates && taCandidates.length > 0) {
        const compatible = taCandidates.filter(
          (candidate) =>
            item.duration <= 0 ||
            candidate.duration <= 0 ||
            Math.abs(item.duration - candidate.duration) <= 2
        )
        if (compatible.length > 0) {
          return {
            track: pickClosestDurationCandidate(compatible, item.duration),
            matchedBy: 'title-artist'
          }
        }
      }
    }

    return null
  }

  return { add, match }
}

/**
 * Sanitizes a folder or file name segment for safe cross-platform local storage.
 */
export function sanitizeSyncPathSegment(name: string, fallback = 'Synced'): string {
  const cleaned = name
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[.\s]+|[.\s]+$/g, '')

  if (!cleaned || cleaned === '.' || cleaned === '..') {
    return fallback
  }

  if (cleaned.length <= 100) {
    return cleaned
  }

  const lastDot = cleaned.lastIndexOf('.')
  if (lastDot > 0 && cleaned.length - lastDot <= 12) {
    const ext = cleaned.slice(lastDot)
    const stem = cleaned.slice(0, 100 - ext.length).replace(/[.\s]+$/g, '')
    return `${stem || fallback}${ext}`
  }

  return cleaned.slice(0, 100).replace(/[.\s]+$/g, '') || fallback
}

/**
 * Produces a collision-free local filename for a downloaded synced track.
 */
export function buildSyncedTrackFilename(
  item: Pick<WifiSyncManifestTrack, 'trackId' | 'filename' | 'format'>,
  usedLowerNames: Set<string>
): string {
  const extFallback = item.format ? item.format.replace(/^\.+/, '').toLowerCase() : 'mp3'
  const fallbackName = `track_${item.trackId}.${extFallback || 'mp3'}`
  let safeName = sanitizeSyncPathSegment(item.filename, fallbackName)
  if (!/\.[A-Za-z0-9]{1,8}$/.test(safeName)) {
    safeName = `${safeName}.${extFallback || 'mp3'}`
  }

  if (!usedLowerNames.has(safeName.toLocaleLowerCase())) {
    usedLowerNames.add(safeName.toLocaleLowerCase())
    return safeName
  }

  const lastDot = safeName.lastIndexOf('.')
  const stem = lastDot > 0 ? safeName.slice(0, lastDot) : safeName
  const ext = lastDot > 0 ? safeName.slice(lastDot) : `.${extFallback || 'mp3'}`
  let candidate = sanitizeSyncPathSegment(`${stem}_${item.trackId}${ext}`, fallbackName)
  let counter = 2
  while (usedLowerNames.has(candidate.toLocaleLowerCase())) {
    candidate = sanitizeSyncPathSegment(`${stem}_${item.trackId}_${counter}${ext}`, fallbackName)
    counter++
  }
  usedLowerNames.add(candidate.toLocaleLowerCase())
  return candidate
}

/**
 * Resolves the subfolder under `synced-music/` where downloaded audio files are stored.
 * Individual track syncs share a single `Tracks` folder instead of creating per-song subfolders.
 */
export function resolveSyncTargetSubdir(
  manifest: Pick<WifiSyncManifest, 'sourceType' | 'playlistName'>
): string {
  if (manifest.sourceType === 'tracks') {
    return 'Tracks'
  }
  return sanitizeSyncPathSegment(manifest.playlistName.trim() || 'Synced Playlist', 'Synced Playlist')
}

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  let value = bytes
  let unitIdx = 0
  while (value >= 1024 && unitIdx < units.length - 1) {
    value /= 1024
    unitIdx++
  }
  const decimals = unitIdx === 0 ? 0 : value >= 100 ? 0 : 1
  return `${value.toFixed(decimals)} ${units[unitIdx]}`
}
