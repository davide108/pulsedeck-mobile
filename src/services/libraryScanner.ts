import * as DocumentPicker from 'expo-document-picker'
import { Directory, File, Paths } from 'expo-file-system'
import {
  AssetField,
  MediaType,
  Query,
  requestPermissionsAsync
} from 'expo-media-library'
import { upsertScannedTracks } from '../db/database'
import { deriveTrackMetadataFromFilename } from '../shared/format'
import type { TrackSeedInput } from '../shared/types'

export interface DeviceScanResult {
  granted: boolean
  scanned: number
  imported: number
}

const AUDIO_EXTENSIONS = /\.(mp3|flac|m4a|aac|wav|ogg|opus|wma|aiff)$/i

function sanitizeFileName(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._ -]/g, '_').trim() || `track-${Date.now()}.mp3`
}

/**
 * Scans the device's audio library via Android MediaStore / iOS MediaLibrary (`expo-media-library`).
 */
export async function scanDeviceMusicLibrary(options: {
  skipShortClipsSec: number
  onProgress?: (scanned: number) => void
}): Promise<DeviceScanResult> {
  const permission = await requestPermissionsAsync(false, ['audio'])
  if (!permission.granted) {
    return { granted: false, scanned: 0, imported: 0 }
  }

  const pageSize = 150
  let offset = 0
  let scanned = 0
  let imported = 0
  const pendingSeeds: TrackSeedInput[] = []

  while (true) {
    const assets = await new Query()
      .eq(AssetField.MEDIA_TYPE, MediaType.AUDIO)
      .offset(offset)
      .limit(pageSize)
      .exe()

    if (assets.length === 0) {
      break
    }

    for (const asset of assets) {
      scanned++
      try {
        const info = await asset.getInfo()
        const filename = info.filename || `Audio_${scanned}.mp3`
        const duration =
          typeof info.duration === 'number' && Number.isFinite(info.duration)
            ? info.duration
            : 0

        if (duration > 0 && duration < options.skipShortClipsSec) {
          continue
        }

        const uri = info.uri || (await asset.getUri())
        if (!uri) continue

        const derived = deriveTrackMetadataFromFilename(filename)
        pendingSeeds.push({
          uri,
          mediaId: asset.id,
          filename,
          title: derived.title,
          artist: derived.artist,
          album: derived.album,
          duration,
          artworkUri: null,
          addedAt:
            typeof info.creationTime === 'number' && info.creationTime > 0
              ? Math.round(info.creationTime * 1000)
              : Date.now()
        })
      } catch {
        // Skip unreadable media entries without halting the full library scan
      }
    }

    if (pendingSeeds.length >= 100) {
      imported += await upsertScannedTracks(pendingSeeds.splice(0, pendingSeeds.length))
    }

    options.onProgress?.(scanned)

    if (assets.length < pageSize) {
      break
    }
    offset += assets.length
  }

  if (pendingSeeds.length > 0) {
    imported += await upsertScannedTracks(pendingSeeds)
  }

  return { granted: true, scanned, imported }
}

/**
 * Prompts the user to pick one or more audio files and copies them into app document storage
 * so playback URIs remain valid across cache purges.
 */
export async function importAudioFilesViaPicker(): Promise<number> {
  const picked = await DocumentPicker.getDocumentAsync({
    type: 'audio/*',
    multiple: true,
    copyToCacheDirectory: true
  })

  if (picked.canceled || !picked.assets || picked.assets.length === 0) {
    return 0
  }

  const importDir = new Directory(Paths.document, 'imported-audio')
  importDir.create({ intermediates: true, idempotent: true })

  const seeds: TrackSeedInput[] = []
  for (const item of picked.assets) {
    const originalName = item.name || `track-${Date.now()}.mp3`
    const safeName = sanitizeFileName(originalName)
    let destFile = new File(importDir, safeName)
    if (destFile.exists) {
      const extMatch = AUDIO_EXTENSIONS.exec(safeName)
      const ext = extMatch ? extMatch[0] : '.mp3'
      const stem = extMatch ? safeName.slice(0, -ext.length) : safeName
      destFile = new File(importDir, `${stem}-${Date.now()}${ext}`)
    }

    const srcFile = new File(item.uri)
    await srcFile.copy(destFile)

    const derived = deriveTrackMetadataFromFilename(originalName)
    seeds.push({
      uri: destFile.uri,
      mediaId: null,
      filename: originalName,
      title: derived.title,
      artist: derived.artist,
      album: derived.album,
      duration: 0,
      artworkUri: null,
      addedAt: Date.now()
    })
  }

  return upsertScannedTracks(seeds)
}
