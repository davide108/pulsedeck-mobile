import { Directory, File, FileMode } from 'expo-file-system'
import {
  pruneMissingFolderTracks,
  updateFolderLastScanned,
  updateTrackDetails,
  upsertFolder,
  upsertScannedTracks
} from '../db/database'
import { parseAudioMetadata, type RandomAccessReader } from '../shared/audioMetadata'
import { deriveTrackMetadataFromFilename } from '../shared/format'
import type { FolderRecord, MobileTrack, TrackSeedInput } from '../shared/types'
import { cacheFolderCoverFile, saveEmbeddedArtwork } from './artworkCache'

const AUDIO_FILE_RE = /\.(mp3|flac|m4a|aac|wav|ogg|opus|wma|mp4)$/i
const COVER_FILE_RE = /^(cover|folder|front|album|artwork)\.(jpe?g|png)$/i

export interface FolderScanSummary {
  scannedFiles: number
  importedTracks: number
  folderErrors: string[]
}

export function formatSafDisplayPath(uri: string, fallbackName: string): string {
  try {
    const decoded = decodeURIComponent(uri)
    const treeMarker = '/tree/'
    const idx = decoded.indexOf(treeMarker)
    if (idx !== -1) {
      let spec = decoded.slice(idx + treeMarker.length)
      const docIdx = spec.indexOf('/document/')
      if (docIdx !== -1) {
        spec = spec.slice(0, docIdx)
      }
      const colonIdx = spec.indexOf(':')
      if (colonIdx !== -1) {
        const root = spec.slice(0, colonIdx)
        const rel = spec.slice(colonIdx + 1)
        const label = root === 'primary' ? 'Internal Storage' : root
        return rel ? `${label} / ${rel.split('/').join(' / ')}` : label
      }
    }
  } catch {
    // Fall back cleanly
  }
  return fallbackName || 'Music Folder'
}

export async function pickMusicFolder(): Promise<FolderRecord | null> {
  try {
    const picked = await Directory.pickDirectoryAsync()
    const rawName = picked.name?.trim()
    const displayPath = formatSafDisplayPath(picked.uri, rawName || 'Music Folder')
    const segments = displayPath.split(' / ').filter(Boolean)
    const name = rawName || segments[segments.length - 1] || 'Music Folder'
    return await upsertFolder(picked.uri, name, displayPath)
  } catch (err) {
    const msg = err instanceof Error ? err.message.toLowerCase() : ''
    if (msg.includes('cancel')) {
      return null
    }
    throw err
  }
}

interface ReadFileMetadataResult {
  title: string
  artist: string
  album: string
  albumArtist: string | null
  genre: string | null
  year: number | null
  trackNumber: number | null
  codec: string | null
  bitrate: number | null
  sampleRate: number | null
  channels: number | null
  fileSize: number | null
  duration: number
  artworkUri: string | null
}

async function readMetadataForFile(
  file: File,
  options?: { filenameHint?: string; skipArtwork?: boolean }
): Promise<ReadFileMetadataResult> {
  const filename = options?.filenameHint || file.name || 'Unknown Track.mp3'
  let handle: ReturnType<File['open']> | null = null
  try {
    handle = file.open(FileMode.ReadOnly)
    const size = handle.size ?? file.size ?? 0
    const reader: RandomAccessReader = {
      size,
      async read(offset: number, length: number): Promise<Uint8Array> {
        if (!handle || offset >= size || length <= 0) return new Uint8Array(0)
        handle.offset = offset
        return await handle.readBytes(Math.min(length, size - offset))
      }
    }

    const parsed = await parseAudioMetadata(reader, filename)
    const fallback = deriveTrackMetadataFromFilename(
      filename,
      parsed.title,
      parsed.artist,
      parsed.album
    )
    const artworkUri = options?.skipArtwork ? null : await saveEmbeddedArtwork(parsed.artwork)

    return {
      title: fallback.title,
      artist: fallback.artist,
      album: fallback.album,
      albumArtist: parsed.albumArtist,
      genre: parsed.genre,
      year: parsed.year,
      trackNumber: parsed.trackNumber,
      codec: parsed.codec,
      bitrate: parsed.bitrate,
      sampleRate: parsed.sampleRate,
      channels: parsed.channels,
      fileSize: size > 0 ? size : null,
      duration: parsed.duration,
      artworkUri
    }
  } catch {
    const fallback = deriveTrackMetadataFromFilename(filename)
    const fallbackSize = typeof file.size === 'number' && file.size > 0 ? file.size : null
    return {
      title: fallback.title,
      artist: fallback.artist,
      album: fallback.album,
      albumArtist: null,
      genre: null,
      year: null,
      trackNumber: null,
      codec: null,
      bitrate: null,
      sampleRate: null,
      channels: null,
      fileSize: fallbackSize,
      duration: 0,
      artworkUri: null
    }
  } finally {
    try {
      handle?.close()
    } catch {
      // Ignore close error
    }
  }
}

export async function inspectTrackDetails(track: MobileTrack): Promise<MobileTrack> {
  try {
    const file = new File(track.uri)
    const meta = await readMetadataForFile(file, {
      filenameHint: track.filename,
      skipArtwork: Boolean(track.artworkUri)
    })
    const updated = await updateTrackDetails(track.id, {
      albumArtist: meta.albumArtist ?? track.albumArtist,
      genre: meta.genre ?? track.genre,
      year: meta.year ?? track.year,
      trackNumber: meta.trackNumber ?? track.trackNumber,
      codec: meta.codec ?? track.codec,
      bitrate: meta.bitrate ?? track.bitrate,
      sampleRate: meta.sampleRate ?? track.sampleRate,
      channels: meta.channels ?? track.channels,
      fileSize: meta.fileSize ?? track.fileSize,
      duration: track.duration <= 0 ? meta.duration : track.duration,
      artworkUri: track.artworkUri ?? meta.artworkUri
    })
    return updated ?? track
  } catch {
    return track
  }
}

async function scanDirectoryRecursive(
  dir: Directory,
  folderId: number,
  options: { skipShortClipsSec: number },
  seenUris: Set<string>,
  pendingSeeds: TrackSeedInput[],
  counters: { scanned: number; imported: number },
  onProgress?: (scanned: number) => void
): Promise<void> {
  const entries = dir.list()
  const subDirs: Directory[] = []
  const audioFiles: File[] = []
  let folderCoverFile: File | null = null

  for (const entry of entries) {
    if (entry instanceof Directory) {
      if (!entry.name.startsWith('.')) {
        subDirs.push(entry)
      }
    } else if (entry instanceof File) {
      const name = entry.name || ''
      if (AUDIO_FILE_RE.test(name)) {
        audioFiles.push(entry)
      } else if (!folderCoverFile && COVER_FILE_RE.test(name)) {
        folderCoverFile = entry
      }
    }
  }

  let fallbackCoverUri: string | null | undefined

  for (const audioFile of audioFiles) {
    counters.scanned++
    onProgress?.(counters.scanned)

    const meta = await readMetadataForFile(audioFile)
    if (
      options.skipShortClipsSec > 0 &&
      meta.duration > 0 &&
      meta.duration < options.skipShortClipsSec
    ) {
      continue
    }

    let artworkUri = meta.artworkUri
    if (!artworkUri && folderCoverFile) {
      if (fallbackCoverUri === undefined) {
        fallbackCoverUri = await cacheFolderCoverFile(folderCoverFile)
      }
      artworkUri = fallbackCoverUri
    }

    seenUris.add(audioFile.uri)
    pendingSeeds.push({
      folderId,
      uri: audioFile.uri,
      mediaId: null,
      filename: audioFile.name || 'track.mp3',
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      albumArtist: meta.albumArtist,
      genre: meta.genre,
      year: meta.year,
      trackNumber: meta.trackNumber,
      codec: meta.codec,
      bitrate: meta.bitrate,
      sampleRate: meta.sampleRate,
      channels: meta.channels,
      fileSize: meta.fileSize,
      duration: meta.duration,
      artworkUri,
      addedAt:
        typeof audioFile.creationTime === 'number' && audioFile.creationTime > 0
          ? audioFile.creationTime
          : Date.now()
    })

    if (pendingSeeds.length >= 40) {
      counters.imported += await upsertScannedTracks(pendingSeeds.splice(0, pendingSeeds.length))
    }
  }

  for (const sub of subDirs) {
    await scanDirectoryRecursive(
      sub,
      folderId,
      options,
      seenUris,
      pendingSeeds,
      counters,
      onProgress
    )
  }
}

export async function scanSingleMusicFolder(
  folder: FolderRecord,
  options: {
    skipShortClipsSec: number
    onProgress?: (scanned: number) => void
  }
): Promise<FolderScanSummary> {
  const dir = new Directory(folder.uri)
  const seenUris = new Set<string>()
  const pendingSeeds: TrackSeedInput[] = []
  const counters = { scanned: 0, imported: 0 }
  const folderErrors: string[] = []

  try {
    await scanDirectoryRecursive(
      dir,
      folder.id,
      options,
      seenUris,
      pendingSeeds,
      counters,
      options.onProgress
    )
    if (pendingSeeds.length > 0) {
      counters.imported += await upsertScannedTracks(pendingSeeds.splice(0, pendingSeeds.length))
    }
    await pruneMissingFolderTracks(folder.id, seenUris)
    await updateFolderLastScanned(folder.id)
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Unable to access folder'
    folderErrors.push(`${folder.name}: ${msg}`)
  }

  return {
    scannedFiles: counters.scanned,
    importedTracks: counters.imported,
    folderErrors
  }
}

export async function scanMusicFolders(
  folders: FolderRecord[],
  options: {
    skipShortClipsSec: number
    onProgress?: (info: { folderName: string; scanned: number }) => void
  }
): Promise<FolderScanSummary> {
  let scannedFiles = 0
  let importedTracks = 0
  const folderErrors: string[] = []

  for (const folder of folders) {
    const res = await scanSingleMusicFolder(folder, {
      skipShortClipsSec: options.skipShortClipsSec,
      onProgress: (count) => {
        options.onProgress?.({
          folderName: folder.name,
          scanned: scannedFiles + count
        })
      }
    })
    scannedFiles += res.scannedFiles
    importedTracks += res.importedTracks
    folderErrors.push(...res.folderErrors)
  }

  return { scannedFiles, importedTracks, folderErrors }
}
