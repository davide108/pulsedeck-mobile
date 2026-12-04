import { Directory, File, Paths } from 'expo-file-system'
import type { EmbeddedArtwork } from '../shared/audioMetadata'

type ArtworkInput = EmbeddedArtwork

function fnv1a64Hex(bytes: Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b9
  const step = Math.max(1, Math.floor(bytes.length / 4096))
  for (let i = 0; i < bytes.length; i += step) {
    h1 ^= bytes[i]
    h1 = Math.imul(h1, 0x01000193)
    h2 ^= bytes[i] ^ (i & 0xff)
    h2 = Math.imul(h2, 0x85ebca6b)
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}_${bytes.length}`
}

function getArtworkDir(): Directory {
  const dir = new Directory(Paths.document, 'artwork-cache')
  dir.create({ intermediates: true, idempotent: true })
  return dir
}

function resolveArtworkExtension(mimeType?: string | null): string {
  const normalized = (mimeType ?? '').toLowerCase()
  if (normalized.includes('png')) return 'png'
  if (normalized.includes('webp')) return 'webp'
  return 'jpg'
}

export async function saveArtworkBytes(
  bytes: Uint8Array,
  mimeType?: string | null
): Promise<string | null> {
  if (!bytes || bytes.length === 0) return null
  try {
    const ext = resolveArtworkExtension(mimeType)
    const name = `${fnv1a64Hex(bytes)}.${ext}`
    const target = new File(getArtworkDir(), name)
    if (!target.exists) {
      await target.write(bytes)
    }
    return target.uri
  } catch {
    return null
  }
}

export async function saveEmbeddedArtwork(artwork: ArtworkInput | null | undefined): Promise<string | null> {
  if (!artwork || artwork.data.length === 0) return null
  return saveArtworkBytes(artwork.data, artwork.mimeType)
}

export async function cacheFolderCoverFile(sourceFile: File): Promise<string | null> {
  try {
    const bytes = await sourceFile.bytes()
    if (bytes.length === 0) return null
    const lower = sourceFile.name.toLowerCase()
    const mimeType = lower.endsWith('.png') ? 'image/png' : 'image/jpeg'
    return saveEmbeddedArtwork({ data: bytes, mimeType })
  } catch {
    return null
  }
}
