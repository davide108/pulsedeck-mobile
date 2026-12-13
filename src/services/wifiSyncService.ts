import { Directory, File, Paths } from 'expo-file-system'
import { Platform } from 'react-native'
import {
  createPlaylist,
  getTrackByUri,
  listTracks,
  markTracksLiked,
  setPlaylistTracksInOrder,
  upsertScannedTracks
} from '../db/database'
import { normalizeArtistString } from '../shared/artists'
import type { TrackSeedInput } from '../shared/types'
import {
  buildSyncAuthHeaders,
  buildSyncedTrackFilename,
  createLocalTrackMatcher,
  parseSyncManifest,
  resolveSyncEndpointUrl,
  resolveSyncTargetSubdir,
  type WifiSyncCompletePayload,
  type WifiSyncConnection,
  type WifiSyncManifest,
  type WifiSyncManifestTrack,
  type WifiSyncSourceType
} from '../shared/wifiSync'
import { useLibraryStore } from '../store/useLibraryStore'
import { saveArtworkBytes } from './artworkCache'

export class SyncCancelledError extends Error {
  constructor(message = 'Wi-Fi playlist sync was cancelled.') {
    super(message)
    this.name = 'SyncCancelledError'
  }
}

export type WifiSyncPhase = 'matching' | 'downloading' | 'finalizing' | 'done'

export interface WifiSyncProgress {
  phase: WifiSyncPhase
  totalTracks: number
  processedTracks: number
  matchedCount: number
  downloadedCount: number
  skippedCount: number
  bytesDownloaded: number
  totalBytesToDownload: number
  currentTrackTitle: string | null
}

export interface WifiSyncPreview {
  matchedCount: number
  toDownloadCount: number
  bytesToDownload: number
}

export interface WifiSyncSummary {
  playlistId: number | null
  playlistName: string
  sourceType: WifiSyncSourceType
  totalTracks: number
  matchedCount: number
  downloadedCount: number
  skippedCount: number
  failedTracks: string[]
  notifiedPc: boolean
}

const MANIFEST_TIMEOUT_MS = 10_000
const COMPLETE_TIMEOUT_MS = 5_000

function isAbortError(err: unknown, signal?: AbortSignal): boolean {
  if (signal?.aborted) return true
  if (err instanceof SyncCancelledError) return true
  if (err && typeof err === 'object' && 'name' in err) {
    return (err as { name?: unknown }).name === 'AbortError'
  }
  return false
}

function getMobileDeviceName(): string {
  if (Platform.OS === 'android') {
    const constants = Platform.constants as { Model?: string; Brand?: string } | undefined
    const model = constants?.Model?.trim()
    if (model) return model
    return 'Android Device'
  }
  if (Platform.OS === 'ios') {
    return 'iPhone'
  }
  return 'PulseDeck Mobile'
}

function createCombinedTimeoutSignal(
  timeoutMs: number,
  callerSignal?: AbortSignal
): { signal: AbortSignal; cleanup: () => void; didTimeout: () => boolean } {
  const controller = new AbortController()
  let timedOut = false

  const onCallerAbort = () => {
    controller.abort()
  }

  if (callerSignal) {
    if (callerSignal.aborted) {
      controller.abort()
    } else {
      callerSignal.addEventListener('abort', onCallerAbort, { once: true })
    }
  }

  const timer = setTimeout(() => {
    timedOut = true
    controller.abort()
  }, timeoutMs)

  return {
    signal: controller.signal,
    didTimeout: () => timedOut,
    cleanup: () => {
      clearTimeout(timer)
      callerSignal?.removeEventListener('abort', onCallerAbort)
    }
  }
}

export async function fetchSyncManifest(
  connection: WifiSyncConnection,
  callerSignal?: AbortSignal
): Promise<WifiSyncManifest> {
  if (callerSignal?.aborted) {
    throw new SyncCancelledError()
  }

  const url = resolveSyncEndpointUrl(connection.baseUrl, '/api/sync/v1/manifest')
  const { signal, cleanup, didTimeout } = createCombinedTimeoutSignal(
    MANIFEST_TIMEOUT_MS,
    callerSignal
  )

  try {
    const response = await fetch(url, {
      method: 'GET',
      headers: {
        ...buildSyncAuthHeaders(connection),
        Accept: 'application/json'
      },
      signal
    })

    if (response.status === 401) {
      throw new Error('Invalid PIN or expired sync link. Check the code on your PC and try again.')
    }
    if (response.status === 429) {
      throw new Error('Too many failed PIN attempts. Wait 60 seconds and try again.')
    }
    if (!response.ok) {
      throw new Error(`PC returned HTTP ${response.status} while loading playlist manifest.`)
    }

    const json: unknown = await response.json()
    return parseSyncManifest(json)
  } catch (err) {
    if (callerSignal?.aborted) {
      throw new SyncCancelledError()
    }
    if (didTimeout() || isAbortError(err)) {
      throw new Error(
        'Could not reach your PC. Make sure both devices are on the same Wi-Fi network and the sync dialog is open.'
      )
    }
    if (err instanceof TypeError) {
      throw new Error(
        'Could not reach your PC. Make sure both devices are on the same Wi-Fi network and the sync dialog is open.'
      )
    }
    throw err instanceof Error ? err : new Error('Failed to connect to PC.')
  } finally {
    cleanup()
  }
}

export async function previewWifiPlaylistSync(
  manifest: WifiSyncManifest
): Promise<WifiSyncPreview> {
  const existingTracks = await listTracks()
  const matcher = createLocalTrackMatcher(existingTracks)

  let matchedCount = 0
  let toDownloadCount = 0
  let bytesToDownload = 0

  for (const item of manifest.tracks) {
    if (matcher.match(item)) {
      matchedCount++
    } else {
      toDownloadCount++
      bytesToDownload += Math.max(0, item.fileSize)
    }
  }

  return {
    matchedCount,
    toDownloadCount,
    bytesToDownload
  }
}

function estimateBitrateKbps(fileSize: number, durationSec: number): number | null {
  if (!Number.isFinite(fileSize) || !Number.isFinite(durationSec) || fileSize <= 0 || durationSec <= 0) {
    return null
  }
  const kbps = Math.round((fileSize * 8) / (durationSec * 1000))
  return Number.isFinite(kbps) && kbps > 0 ? kbps : null
}

async function fetchSyncedArtwork(
  connection: WifiSyncConnection,
  item: WifiSyncManifestTrack,
  headers: Record<string, string>,
  signal?: AbortSignal
): Promise<string | null> {
  if (!item.hasArtwork || !item.artworkPath) return null
  try {
    const artworkUrl = resolveSyncEndpointUrl(connection.baseUrl, item.artworkPath)
    const response = await fetch(artworkUrl, {
      method: 'GET',
      headers,
      signal
    })
    if (!response.ok) return null
    const buffer = await response.arrayBuffer()
    if (buffer.byteLength === 0) return null
    return await saveArtworkBytes(new Uint8Array(buffer), response.headers.get('content-type'))
  } catch (err) {
    if (isAbortError(err, signal)) {
      throw new SyncCancelledError()
    }
    return null
  }
}

async function postSyncComplete(
  connection: WifiSyncConnection,
  payload: WifiSyncCompletePayload
): Promise<boolean> {
  const { signal, cleanup } = createCombinedTimeoutSignal(COMPLETE_TIMEOUT_MS)
  try {
    const url = resolveSyncEndpointUrl(connection.baseUrl, '/api/sync/v1/complete')
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        ...buildSyncAuthHeaders(connection),
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(payload),
      signal
    })
    return response.ok
  } catch {
    return false
  } finally {
    cleanup()
  }
}

export async function executeWifiPlaylistSync(
  connection: WifiSyncConnection,
  manifest: WifiSyncManifest,
  options?: {
    onProgress?: (progress: WifiSyncProgress) => void
    signal?: AbortSignal
  }
): Promise<WifiSyncSummary> {
  const signal = options?.signal
  const emit = (progress: WifiSyncProgress) => {
    options?.onProgress?.(progress)
  }

  if (signal?.aborted) {
    throw new SyncCancelledError()
  }

  const orderedTracks = [...manifest.tracks].sort((a, b) => a.index - b.index)
  const totalTracks = orderedTracks.length

  emit({
    phase: 'matching',
    totalTracks,
    processedTracks: 0,
    matchedCount: 0,
    downloadedCount: 0,
    skippedCount: 0,
    bytesDownloaded: 0,
    totalBytesToDownload: 0,
    currentTrackTitle: null
  })

  const existingTracks = await listTracks()
  const matcher = createLocalTrackMatcher(existingTracks)

  let totalBytesToDownload = 0
  for (const item of orderedTracks) {
    if (!matcher.match(item)) {
      totalBytesToDownload += Math.max(0, item.fileSize)
    }
  }

  const syncDir = new Directory(
    Paths.document,
    'synced-music',
    resolveSyncTargetSubdir(manifest)
  )
  syncDir.create({ intermediates: true, idempotent: true })

  const headers = buildSyncAuthHeaders(connection)
  const usedFileNames = new Set<string>()
  const resolvedTrackIds: number[] = []
  const failedTracks: string[] = []

  let processedTracks = 0
  let matchedCount = 0
  let downloadedCount = 0
  let skippedCount = 0
  let completedBytes = 0

  for (const item of orderedTracks) {
    if (signal?.aborted) {
      throw new SyncCancelledError()
    }

    const existingMatch = matcher.match(item)
    if (existingMatch) {
      resolvedTrackIds.push(existingMatch.track.id)
      matchedCount++
      processedTracks++
      emit({
        phase: 'downloading',
        totalTracks,
        processedTracks,
        matchedCount,
        downloadedCount,
        skippedCount,
        bytesDownloaded: completedBytes,
        totalBytesToDownload,
        currentTrackTitle: item.title || item.filename
      })
      continue
    }

    emit({
      phase: 'downloading',
      totalTracks,
      processedTracks,
      matchedCount,
      downloadedCount,
      skippedCount,
      bytesDownloaded: completedBytes,
      totalBytesToDownload,
      currentTrackTitle: item.title || item.filename
    })

    const localFilename = buildSyncedTrackFilename(item, usedFileNames)
    const destFile = new File(syncDir, localFilename)
    const audioUrl = resolveSyncEndpointUrl(connection.baseUrl, item.downloadPath)

    let downloadedFile: File
    try {
      downloadedFile = await File.downloadFileAsync(audioUrl, destFile, {
        headers,
        idempotent: true,
        signal,
        onProgress: ({ bytesWritten }) => {
          emit({
            phase: 'downloading',
            totalTracks,
            processedTracks,
            matchedCount,
            downloadedCount,
            skippedCount,
            bytesDownloaded: completedBytes + Math.max(0, bytesWritten),
            totalBytesToDownload,
            currentTrackTitle: item.title || item.filename
          })
        }
      })
    } catch (err) {
      try {
        if (destFile.exists) destFile.delete()
      } catch {
        // Ignore cleanup failure for partial file
      }
      if (isAbortError(err, signal)) {
        throw new SyncCancelledError()
      }
      skippedCount++
      processedTracks++
      failedTracks.push(item.title || item.filename)
      emit({
        phase: 'downloading',
        totalTracks,
        processedTracks,
        matchedCount,
        downloadedCount,
        skippedCount,
        bytesDownloaded: completedBytes,
        totalBytesToDownload,
        currentTrackTitle: item.title || item.filename
      })
      continue
    }

    if (signal?.aborted) {
      throw new SyncCancelledError()
    }

    const actualSize =
      typeof downloadedFile.size === 'number' && downloadedFile.size > 0
        ? downloadedFile.size
        : item.fileSize > 0
          ? item.fileSize
          : null
    completedBytes += actualSize ?? Math.max(0, item.fileSize)

    const artworkUri = await fetchSyncedArtwork(connection, item, headers, signal)

    const normalizedArtist = normalizeArtistString(item.artist) ?? (item.artist || 'Unknown Artist')
    const normalizedAlbumArtist = item.albumArtist
      ? normalizeArtistString(item.albumArtist) ?? item.albumArtist
      : null

    const seed: TrackSeedInput = {
      folderId: null,
      uri: downloadedFile.uri,
      mediaId: null,
      filename: item.filename,
      title: item.title || item.filename,
      artist: normalizedArtist,
      album: item.album || 'Local Library',
      albumArtist: normalizedAlbumArtist,
      genre: item.genre,
      year: item.year,
      trackNumber: item.trackNumber,
      codec: item.format ? item.format.toUpperCase() : null,
      bitrate: actualSize ? estimateBitrateKbps(actualSize, item.duration) : null,
      sampleRate: null,
      channels: null,
      fileSize: actualSize,
      duration: item.duration,
      artworkUri,
      addedAt: Date.now()
    }

    await upsertScannedTracks([seed])
    const persisted = await getTrackByUri(seed.uri)
    if (persisted) {
      resolvedTrackIds.push(persisted.id)
      matcher.add(persisted)
      downloadedCount++
    } else {
      skippedCount++
      failedTracks.push(item.title || item.filename)
    }

    processedTracks++
    emit({
      phase: 'downloading',
      totalTracks,
      processedTracks,
      matchedCount,
      downloadedCount,
      skippedCount,
      bytesDownloaded: completedBytes,
      totalBytesToDownload,
      currentTrackTitle: item.title || item.filename
    })
  }

  emit({
    phase: 'finalizing',
    totalTracks,
    processedTracks,
    matchedCount,
    downloadedCount,
    skippedCount,
    bytesDownloaded: completedBytes,
    totalBytesToDownload,
    currentTrackTitle: null
  })

  let createdPlaylistId: number | null = null
  let summaryName =
    manifest.playlistName.trim() ||
    (manifest.sourceType === 'tracks'
      ? totalTracks === 1
        ? (orderedTracks[0]?.title || '1 Song')
        : `${totalTracks} Songs`
      : 'Synced Playlist')

  if (manifest.sourceType !== 'tracks') {
    const playlist = await createPlaylist(summaryName)
    await setPlaylistTracksInOrder(playlist.id, resolvedTrackIds)
    if (manifest.sourceType === 'liked') {
      await markTracksLiked(resolvedTrackIds)
    }
    createdPlaylistId = playlist.id
    summaryName = playlist.name
  }

  await useLibraryStore.getState().refreshLibrary()

  const notifiedPc = await postSyncComplete(connection, {
    matchedCount,
    downloadedCount,
    skippedCount,
    deviceName: getMobileDeviceName()
  })

  emit({
    phase: 'done',
    totalTracks,
    processedTracks,
    matchedCount,
    downloadedCount,
    skippedCount,
    bytesDownloaded: completedBytes,
    totalBytesToDownload,
    currentTrackTitle: null
  })

  return {
    playlistId: createdPlaylistId,
    playlistName: summaryName,
    sourceType: manifest.sourceType,
    totalTracks,
    matchedCount,
    downloadedCount,
    skippedCount,
    failedTracks,
    notifiedPc
  }
}
