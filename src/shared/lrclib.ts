import { getPrimaryArtist } from './artists'
import { cleanQueryText, isSyncedLrc } from './lrcParser'
import type { MobileTrack } from './types'

const LRCLIB_BASE_URL = 'https://lrclib.net/api'
const LRCLIB_TIMEOUT_MS = 8000

const LRCLIB_HEADERS: Record<string, string> = {
  'User-Agent': 'PulseDeckMobile/0.1.0 (https://github.com/davide108/pulsedeck-mobile)',
  Accept: 'application/json'
}

export interface LrclibApiItem {
  id?: number
  name?: string | null
  trackName?: string | null
  artistName?: string | null
  albumName?: string | null
  duration?: number | null
  instrumental?: boolean | null
  plainLyrics?: string | null
  syncedLyrics?: string | null
}

function hasPlainLyrics(item: LrclibApiItem): boolean {
  return typeof item.plainLyrics === 'string' && item.plainLyrics.trim().length > 0
}

function normalizeMatchText(value: string | null | undefined): string {
  if (!value) return ''
  const cleaned = cleanQueryText(value)
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
  return cleaned || value.toLowerCase().trim()
}

function scoreTextMatch(candidateRaw: string | null | undefined, targetRaw: string): number {
  const normTarget = normalizeMatchText(targetRaw)
  if (!normTarget) return 0

  const normCand = normalizeMatchText(candidateRaw)
  if (!normCand) return -5
  if (normCand === normTarget) return 30
  if (normCand.includes(normTarget) || normTarget.includes(normCand)) return 18

  const targetTokens = new Set(normTarget.split(' ').filter(Boolean))
  const candTokens = new Set(normCand.split(' ').filter(Boolean))
  if (targetTokens.size === 0 || candTokens.size === 0) return 0

  let overlap = 0
  for (const token of targetTokens) {
    if (candTokens.has(token)) overlap++
  }

  return overlap > 0 ? Math.round((overlap / targetTokens.size) * 12) : -5
}

export function selectBestLrclibCandidate(
  candidates: LrclibApiItem[],
  trackDurationSec: number,
  targetTitle: string,
  targetArtist: string
): LrclibApiItem | null {
  if (!Array.isArray(candidates) || candidates.length === 0) {
    return null
  }

  const hasTrackDuration =
    typeof trackDurationSec === 'number' &&
    Number.isFinite(trackDurationSec) &&
    trackDurationSec > 0
  const useArtistScore =
    targetArtist.trim().length > 0 && targetArtist.trim().toLowerCase() !== 'unknown artist'

  let best: { item: LrclibApiItem; tier: number; score: number; durationDiff: number } | null =
    null

  for (const item of candidates) {
    if (!item || typeof item !== 'object') continue

    const synced = isSyncedLrc(item.syncedLyrics)
    const plain = hasPlainLyrics(item)
    const instrumental = item.instrumental === true

    if (!synced && !plain && !instrumental) {
      continue
    }

    const tier = synced ? 3 : plain ? 2 : 1

    let durationDiff = Number.POSITIVE_INFINITY
    let durationScore = 0
    if (
      hasTrackDuration &&
      typeof item.duration === 'number' &&
      Number.isFinite(item.duration) &&
      item.duration > 0
    ) {
      durationDiff = Math.abs(item.duration - trackDurationSec)
      durationScore =
        durationDiff <= 10 ? 40 - durationDiff * 2 : Math.max(-40, 15 - durationDiff)
    }

    const candTitle = item.trackName ?? item.name ?? ''
    const titleScore = scoreTextMatch(candTitle, targetTitle)
    const artistScore = useArtistScore ? scoreTextMatch(item.artistName, targetArtist) : 0
    const score = durationScore + titleScore + artistScore

    if (!best) {
      best = { item, tier, score, durationDiff }
      continue
    }

    if (tier !== best.tier) {
      if (tier > best.tier) best = { item, tier, score, durationDiff }
      continue
    }
    if (score !== best.score) {
      if (score > best.score) best = { item, tier, score, durationDiff }
      continue
    }
    if (durationDiff < best.durationDiff) {
      best = { item, tier, score, durationDiff }
    }
  }

  return best ? best.item : null
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), LRCLIB_TIMEOUT_MS)
  try {
    const res = await fetch(url, {
      headers: LRCLIB_HEADERS,
      signal: controller.signal
    })
    if (!res.ok) return null
    return (await res.json()) as T
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

export async function fetchLyricsFromLrclib(
  track: Pick<MobileTrack, 'title' | 'artist' | 'album' | 'duration'>
): Promise<{
  syncedLyrics: string | null
  plainLyrics: string | null
  isInstrumental: boolean
} | null> {
  const cleanedTitle = cleanQueryText(track.title) || track.title.trim()
  if (!cleanedTitle) return null

  const primaryArtist = getPrimaryArtist(track.artist)
  const rawArtist = track.artist.trim()
  const artistCandidates = Array.from(
    new Set(
      [rawArtist, primaryArtist]
        .filter((a) => a.length > 0 && a.toLowerCase() !== 'unknown artist')
    )
  )

  for (const artist of artistCandidates) {
    const params = new URLSearchParams({
      track_name: cleanedTitle,
      artist_name: artist
    })
    if (track.album && track.album.trim().toLowerCase() !== 'unknown album') {
      params.set('album_name', track.album.trim())
    }
    if (Number.isFinite(track.duration) && track.duration > 0) {
      params.set('duration', String(Math.round(track.duration)))
    }

    const direct = await fetchJsonWithTimeout<LrclibApiItem>(`${LRCLIB_BASE_URL}/get?${params}`)
    if (direct && (isSyncedLrc(direct.syncedLyrics) || hasPlainLyrics(direct) || direct.instrumental)) {
      return {
        syncedLyrics: isSyncedLrc(direct.syncedLyrics) ? direct.syncedLyrics!.trim() : null,
        plainLyrics: hasPlainLyrics(direct) ? direct.plainLyrics!.trim() : null,
        isInstrumental: Boolean(direct.instrumental)
      }
    }
  }

  const searchArtist = artistCandidates[0] ?? ''
  const searchParams = new URLSearchParams({
    q: searchArtist ? `${cleanedTitle} ${searchArtist}` : cleanedTitle
  })
  const candidates = await fetchJsonWithTimeout<LrclibApiItem[]>(
    `${LRCLIB_BASE_URL}/search?${searchParams}`
  )
  if (!candidates || candidates.length === 0) return null

  const best = selectBestLrclibCandidate(
    candidates,
    track.duration,
    cleanedTitle,
    searchArtist || track.artist
  )
  if (!best) return null

  return {
    syncedLyrics: isSyncedLrc(best.syncedLyrics) ? best.syncedLyrics!.trim() : null,
    plainLyrics: hasPlainLyrics(best) ? best.plainLyrics!.trim() : null,
    isInstrumental: Boolean(best.instrumental)
  }
}
