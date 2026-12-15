/**
 * Formats seconds as `m:ss` (or `h:mm:ss` when >= 1 hour).
 */
export function formatDuration(seconds: number | null | undefined): string {
  if (typeof seconds !== 'number' || !Number.isFinite(seconds) || seconds < 0) {
    return '0:00'
  }
  const whole = Math.floor(seconds)
  const hrs = Math.floor(whole / 3600)
  const mins = Math.floor((whole % 3600) / 60)
  const secs = whole % 60
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

/**
 * Formats total collection duration as `X min` or `Xh Ym`.
 */
export function formatCollectionDuration(totalSeconds: number | null | undefined): string {
  if (typeof totalSeconds !== 'number' || !Number.isFinite(totalSeconds) || totalSeconds <= 0) {
    return ''
  }
  const totalMins = Math.max(1, Math.round(totalSeconds / 60))
  if (totalMins < 60) {
    return `${totalMins} min`
  }
  const hrs = Math.floor(totalMins / 60)
  const remMins = totalMins % 60
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs}h`
}

function isMissingTag(value: string | null | undefined): boolean {
  if (!value) return true
  const trimmed = value.trim().toLowerCase()
  return (
    trimmed.length === 0 ||
    trimmed === '<unknown>' ||
    trimmed === 'unknown' ||
    trimmed === 'unknown artist' ||
    trimmed === 'unknown album'
  )
}

/**
 * Derives clean track title, artist, and album from an audio filename and optional OS tags.
 */
export function deriveTrackMetadataFromFilename(
  filename: string,
  rawTitle?: string | null,
  rawArtist?: string | null,
  rawAlbum?: string | null
): { title: string; artist: string; album: string } {
  const baseName = filename.replace(/\.[^/.]+$/, '').replace(/_/g, ' ').trim() || 'Unknown Track'

  // Split common "Artist - Title" pattern (supports -, –, —)
  const dashMatch = /^(.+?)\s+[-–—]\s+(.+)$/.exec(baseName)
  const inferredArtist = dashMatch ? dashMatch[1].trim() : null
  const inferredTitle = dashMatch ? dashMatch[2].trim() : null

  const title = !isMissingTag(rawTitle)
    ? rawTitle!.trim()
    : inferredTitle || baseName

  const artist = !isMissingTag(rawArtist)
    ? rawArtist!.trim()
    : inferredArtist || 'Unknown Artist'

  const album = !isMissingTag(rawAlbum)
    ? rawAlbum!.trim()
    : 'Local Library'

  return { title, artist, album }
}
