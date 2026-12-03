import { describe, expect, it } from 'vitest'
import {
  getPrimaryArtist,
  normalizeArtistKey,
  normalizeArtistString,
  parseArtistList,
  pickPreferredArtistDisplayName
} from '../src/shared/artists'

describe('mobile multi-artist parser', () => {
  it('splits comma-separated collaborations cleanly', () => {
    expect(parseArtistList('Daft Punk, Pharrell Williams')).toEqual([
      'Daft Punk',
      'Pharrell Williams'
    ])
  })

  it('splits artists whose names end in digits correctly', () => {
    expect(parseArtistList('D12, 50 Cent')).toEqual(['D12', '50 Cent'])
    expect(parseArtistList('Maroon 5, Wiz Khalifa')).toEqual(['Maroon 5', 'Wiz Khalifa'])
    expect(parseArtistList('U2, blink-182')).toEqual(['U2', 'blink-182'])
  })

  it('preserves protected comma-containing artist names and thousands-grouped numbers', () => {
    expect(parseArtistList('Tyler, The Creator, Kali Uchis')).toEqual([
      'Tyler, The Creator',
      'Kali Uchis'
    ])
    expect(parseArtistList('10,000 Maniacs')).toEqual(['10,000 Maniacs'])
    expect(parseArtistList('Earth, Wind & Fire')).toEqual(['Earth, Wind & Fire'])
  })

  it('splits ID3v2.3 slash-separated and semicolon-separated collaborations while protecting slash artist names', () => {
    expect(parseArtistList('Daft Punk/Pharrell Williams')).toEqual([
      'Daft Punk',
      'Pharrell Williams'
    ])
    expect(parseArtistList('D12 / 50 Cent / Eminem')).toEqual(['D12', '50 Cent', 'Eminem'])
    expect(parseArtistList('Drake; Future')).toEqual(['Drake', 'Future'])
    expect(parseArtistList('AC/DC')).toEqual(['AC/DC'])
    expect(parseArtistList('AC/DC/Metallica')).toEqual(['AC/DC', 'Metallica'])
    expect(parseArtistList('K/DA/Madison Beer')).toEqual(['K/DA', 'Madison Beer'])
    expect(parseArtistList('Tyler, The Creator/Kali Uchis')).toEqual([
      'Tyler, The Creator',
      'Kali Uchis'
    ])
  })

  it('normalizes raw artist strings consistently', () => {
    expect(normalizeArtistString('Daft Punk/Pharrell Williams')).toBe(
      'Daft Punk, Pharrell Williams'
    )
    expect(normalizeArtistString('AC/DC')).toBe('AC/DC')
    expect(normalizeArtistString('AC/DC / Metallica')).toBe('AC/DC, Metallica')
    expect(normalizeArtistString('deadmau5/Deadmau5')).toBe('Deadmau5')
    expect(normalizeArtistString(' / ')).toBeNull()
    expect(normalizeArtistString('')).toBeNull()
  })

  it('deduplicates case variants and falls back to Unknown Artist', () => {
    expect(parseArtistList('deadmau5, Deadmau5')).toEqual(['Deadmau5'])
    expect(parseArtistList('')).toEqual(['Unknown Artist'])
    expect(parseArtistList(null)).toEqual(['Unknown Artist'])
    expect(getPrimaryArtist('2Rare, Lil Durk')).toBe('2Rare')
    expect(normalizeArtistKey('  D12  ')).toBe('d12')
    expect(pickPreferredArtistDisplayName('artist', 'Artist')).toBe('Artist')
  })
})
