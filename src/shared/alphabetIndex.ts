export const ALPHABET_BUCKETS = [
  '#',
  'A',
  'B',
  'C',
  'D',
  'E',
  'F',
  'G',
  'H',
  'I',
  'J',
  'K',
  'L',
  'M',
  'N',
  'O',
  'P',
  'Q',
  'R',
  'S',
  'T',
  'U',
  'V',
  'W',
  'X',
  'Y',
  'Z'
] as const

/**
 * Maps any title or artist label to its fast-scroll bucket (`A`–`Z` or `#`).
 */
export function getAlphabetBucket(label: string): string {
  const trimmed = label.trim()
  if (!trimmed) return '#'
  const first = trimmed[0].normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  if (/^[A-Za-z]$/.test(first)) {
    return first.toUpperCase()
  }
  return '#'
}

/**
 * Builds a lookup map from bucket letter (`#`, `A`..`Z`) to the first matching list index.
 */
export function buildAlphabetIndexMap<T>(
  items: readonly T[],
  getLabel: (item: T) => string
): Record<string, number> {
  const map: Record<string, number> = {}
  for (let i = 0; i < items.length; i++) {
    const bucket = getAlphabetBucket(getLabel(items[i]))
    if (map[bucket] === undefined) {
      map[bucket] = i
    }
  }
  return map
}

/**
 * Resolves the item index for `bucket`, falling back to the nearest populated bucket if empty.
 */
export function resolveNearestLetterIndex(
  indexMap: Record<string, number>,
  bucket: string
): number | null {
  if (indexMap[bucket] !== undefined) {
    return indexMap[bucket]
  }

  const targetIdx = (ALPHABET_BUCKETS as readonly string[]).indexOf(bucket)
  if (targetIdx === -1) return null

  for (let offset = 1; offset < ALPHABET_BUCKETS.length; offset++) {
    const prevIdx = targetIdx - offset
    if (prevIdx >= 0) {
      const prevBucket = ALPHABET_BUCKETS[prevIdx]
      if (indexMap[prevBucket] !== undefined) {
        return indexMap[prevBucket]
      }
    }
    const nextIdx = targetIdx + offset
    if (nextIdx < ALPHABET_BUCKETS.length) {
      const nextBucket = ALPHABET_BUCKETS[nextIdx]
      if (indexMap[nextBucket] !== undefined) {
        return indexMap[nextBucket]
      }
    }
  }

  return null
}
