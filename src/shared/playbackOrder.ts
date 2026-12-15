import type { MobileTrack, RepeatMode } from './types'

/**
 * Builds a Fisher-Yates shuffled list of track IDs.
 * If `currentTrackId` exists in `tracks`, it is placed at index 0 and the
 * remaining tracks are shuffled after it.
 */
export function buildShuffleOrder<T extends Pick<MobileTrack, 'id'>>(
  tracks: T[],
  currentTrackId?: number | null,
  rng: () => number = Math.random
): number[] {
  if (tracks.length === 0) return []

  const remaining =
    currentTrackId != null
      ? tracks.filter((t) => t.id !== currentTrackId).map((t) => t.id)
      : tracks.map((t) => t.id)

  for (let i = remaining.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    const tmp = remaining[i]
    remaining[i] = remaining[j]
    remaining[j] = tmp
  }

  const hasCurrent =
    currentTrackId != null && tracks.some((t) => t.id === currentTrackId)
  return hasCurrent ? [currentTrackId!, ...remaining] : remaining
}

function buildActiveList<T extends Pick<MobileTrack, 'id'>>(
  orderedTracks: T[],
  shuffleOrderIds: number[],
  currentTrackId: number | null,
  shuffle: boolean,
  rng: () => number
): { activeList: T[]; orderIds: number[] } {
  if (!shuffle) {
    return {
      activeList: orderedTracks,
      orderIds: shuffleOrderIds
    }
  }

  const trackById = new Map<number, T>()
  for (const t of orderedTracks) {
    trackById.set(t.id, t)
  }

  const seen = new Set<number>()
  const validTracks: T[] = []
  for (const id of shuffleOrderIds) {
    if (seen.has(id)) continue
    const track = trackById.get(id)
    if (track) {
      seen.add(id)
      validTracks.push(track)
    }
  }

  if (validTracks.length === orderedTracks.length) {
    return {
      activeList: validTracks,
      orderIds: validTracks.map((t) => t.id)
    }
  }

  const freshIds = buildShuffleOrder(orderedTracks, currentTrackId, rng)
  return {
    activeList: freshIds
      .map((id) => trackById.get(id))
      .filter((t): t is T => t !== undefined),
    orderIds: freshIds
  }
}

export interface ResolveNextTrackParams<T extends Pick<MobileTrack, 'id'>> {
  orderedTracks: T[]
  shuffleOrderIds: number[]
  currentTrackId: number | null
  shuffle: boolean
  repeatMode: RepeatMode
  reason: 'natural-end' | 'manual-next'
  rng?: () => number
}

export interface ResolveNextTrackResult<T extends Pick<MobileTrack, 'id'>> {
  nextTrack: T | null
  nextShuffleOrderIds?: number[]
}

export function resolveNormalNextTrack<T extends Pick<MobileTrack, 'id'>>(
  params: ResolveNextTrackParams<T>
): ResolveNextTrackResult<T> {
  const {
    orderedTracks,
    shuffleOrderIds,
    currentTrackId,
    shuffle,
    repeatMode,
    reason,
    rng = Math.random
  } = params

  if (orderedTracks.length === 0) {
    return { nextTrack: null }
  }

  if (reason === 'natural-end' && repeatMode === 'one' && currentTrackId !== null) {
    const sameTrack = orderedTracks.find((t) => t.id === currentTrackId) ?? null
    return {
      nextTrack: sameTrack,
      nextShuffleOrderIds: shuffle ? shuffleOrderIds : undefined
    }
  }

  const { activeList, orderIds } = buildActiveList(
    orderedTracks,
    shuffleOrderIds,
    currentTrackId,
    shuffle,
    rng
  )

  if (activeList.length === 0) {
    return { nextTrack: null }
  }

  const idx = currentTrackId !== null ? activeList.findIndex((t) => t.id === currentTrackId) : -1
  if (idx === -1) {
    return {
      nextTrack: activeList[0],
      nextShuffleOrderIds: shuffle ? orderIds : undefined
    }
  }

  if (idx + 1 < activeList.length) {
    return {
      nextTrack: activeList[idx + 1],
      nextShuffleOrderIds: shuffle ? orderIds : undefined
    }
  }

  if (repeatMode === 'all' || (reason === 'manual-next' && repeatMode === 'one')) {
    if (shuffle && orderedTracks.length > 1) {
      const trackById = new Map(orderedTracks.map((t) => [t.id, t]))
      const freshIds = buildShuffleOrder(orderedTracks, null, rng)
      if (freshIds.length > 1 && freshIds[0] === currentTrackId) {
        const tmp = freshIds[0]
        freshIds[0] = freshIds[1]
        freshIds[1] = tmp
      }
      return {
        nextTrack: trackById.get(freshIds[0]) ?? activeList[0],
        nextShuffleOrderIds: freshIds
      }
    }

    return {
      nextTrack: activeList[0],
      nextShuffleOrderIds: shuffle ? orderIds : undefined
    }
  }

  return {
    nextTrack: null,
    nextShuffleOrderIds: shuffle ? orderIds : undefined
  }
}

export interface ResolvePreviousTrackParams<T extends Pick<MobileTrack, 'id'>> {
  orderedTracks: T[]
  shuffleOrderIds: number[]
  currentTrackId: number | null
  shuffle: boolean
  repeatMode: RepeatMode
  historyStack: T[]
}

export interface ResolvePreviousTrackResult<T extends Pick<MobileTrack, 'id'>> {
  prevTrack: T | null
  consumedHistory: boolean
}

export function resolveNormalPreviousTrack<T extends Pick<MobileTrack, 'id'>>(
  params: ResolvePreviousTrackParams<T>
): ResolvePreviousTrackResult<T> {
  const {
    orderedTracks,
    shuffleOrderIds,
    currentTrackId,
    shuffle,
    repeatMode,
    historyStack
  } = params

  if (historyStack.length > 0) {
    return {
      prevTrack: historyStack[0],
      consumedHistory: true
    }
  }

  if (orderedTracks.length === 0) {
    return { prevTrack: null, consumedHistory: false }
  }

  const { activeList } = buildActiveList(
    orderedTracks,
    shuffleOrderIds,
    currentTrackId,
    shuffle,
    Math.random
  )

  if (activeList.length === 0) {
    return { prevTrack: null, consumedHistory: false }
  }

  const idx = currentTrackId !== null ? activeList.findIndex((t) => t.id === currentTrackId) : -1
  if (idx > 0) {
    return { prevTrack: activeList[idx - 1], consumedHistory: false }
  }

  if (idx === 0 && repeatMode === 'all' && activeList.length > 1) {
    return { prevTrack: activeList[activeList.length - 1], consumedHistory: false }
  }

  return { prevTrack: null, consumedHistory: false }
}

/**
 * Swaps an upcoming track one slot up or down without crossing the active or past tracks.
 */
export function moveUpcomingTrackId(
  ids: number[],
  activeTrackId: number | null,
  trackId: number,
  direction: 'up' | 'down'
): number[] {
  const currentIdx = ids.indexOf(trackId)
  if (currentIdx === -1) return ids

  const activeIdx = activeTrackId !== null ? ids.indexOf(activeTrackId) : -1
  const minIdx = activeIdx >= 0 ? activeIdx + 1 : 0
  if (currentIdx < minIdx) return ids

  const targetIdx = direction === 'up' ? currentIdx - 1 : currentIdx + 1
  if (targetIdx < minIdx || targetIdx >= ids.length) return ids

  const next = [...ids]
  const tmp = next[currentIdx]
  next[currentIdx] = next[targetIdx]
  next[targetIdx] = tmp
  return next
}
