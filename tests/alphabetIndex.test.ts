import { describe, expect, it } from 'vitest'
import {
  buildAlphabetIndexMap,
  getAlphabetBucket,
  resolveNearestLetterIndex
} from '../src/shared/alphabetIndex'

describe('alphabet fast-scroll index helpers', () => {
  it('normalizes letters, diacritics, digits, and symbols into A–Z or #', () => {
    expect(getAlphabetBucket('Birds In The Sky')).toBe('B')
    expect(getAlphabetBucket('afterglow')).toBe('A')
    expect(getAlphabetBucket('Édith Piaf')).toBe('E')
    expect(getAlphabetBucket('2Pac')).toBe('#')
    expect(getAlphabetBucket('(It Goes Like) Nanana')).toBe('#')
    expect(getAlphabetBucket('   ')).toBe('#')
  })

  it('builds a first-occurrence index map and resolves nearest populated buckets', () => {
    const items = ['2Pac', 'Afterglow', 'Audio', 'Delta', 'Zulu']
    const indexMap = buildAlphabetIndexMap(items, (s) => s)

    expect(indexMap).toEqual({
      '#': 0,
      A: 1,
      D: 3,
      Z: 4
    })

    expect(resolveNearestLetterIndex(indexMap, 'A')).toBe(1)
    expect(resolveNearestLetterIndex(indexMap, 'C')).toBe(3)
    expect(resolveNearestLetterIndex(indexMap, 'B')).toBe(1)
    expect(resolveNearestLetterIndex({}, 'A')).toBeNull()
  })
})
