import { Directory, File, Paths } from 'expo-file-system'
import * as Sharing from 'expo-sharing'
import { buildSafeShareFilename, inferAudioMimeType } from '../shared/format'
import type { MobileTrack } from '../shared/types'

/**
 * Shares the actual audio file via the native OS share sheet, caching a
 * shareable copy first when the track is backed by an Android SAF content:// URI.
 */
export async function shareTrackFile(
  track: MobileTrack
): Promise<{ ok: boolean; error?: string }> {
  try {
    const available = await Sharing.isAvailableAsync()
    if (!available) {
      return { ok: false, error: 'File sharing is not available on this device.' }
    }

    const mimeType = inferAudioMimeType(track.filename, track.codec)
    let shareUri: string | null = null

    const isAppLocalFile =
      track.uri.startsWith('file://') &&
      (track.uri.startsWith(Paths.document.uri) || track.uri.startsWith(Paths.cache.uri))

    if (isAppLocalFile) {
      const localFile = new File(track.uri)
      if (localFile.exists) {
        shareUri = localFile.uri
      }
    }

    if (!shareUri) {
      const shareDir = new Directory(Paths.cache, 'shared-tracks')
      shareDir.create({ intermediates: true, idempotent: true })

      for (const entry of shareDir.list()) {
        try {
          entry.delete()
        } catch {
          // Ignore stale cache cleanup failures
        }
      }

      const safeName = buildSafeShareFilename(track.filename, track.title, track.codec)
      const destFile = new File(shareDir, safeName)
      const srcFile = new File(track.uri)

      try {
        await srcFile.copy(destFile, { overwrite: true })
      } catch {
        const bytes = await srcFile.bytes()
        await destFile.write(bytes)
      }

      shareUri = destFile.uri
    }

    await Sharing.shareAsync(shareUri, {
      mimeType,
      dialogTitle: `Share ${track.title}`
    })

    return { ok: true }
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to share this audio file.'
    }
  }
}
