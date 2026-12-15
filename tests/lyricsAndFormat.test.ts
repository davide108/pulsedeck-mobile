import { describe, expect, it } from 'vitest'
import {
  buildSafeShareFilename,
  deriveTrackMetadataFromFilename,
  formatCollectionDuration,
  formatDuration,
  inferAudioMimeType
} from '../src/shared/format'
import {
  cleanQueryText,
  findActiveLyricIndex,
  formatTimestampLrc,
  parseLrc,
  stripLrcTimestamps
} from '../src/shared/lrcParser'
import { selectBestLrclibCandidate } from '../src/shared/lrclib'

describe('mobile lyrics parser & LRCLIB selection', () => {
  it('parses LRC timestamps with offset and resolves active line', () => {
    const raw = `
[offset:-500]
[00:10.00]Line one
[00:20.50][00:30.00]Chorus line
`
    const lines = parseLrc(raw)
    expect(lines).toEqual([
      { timeSec: 9.5, text: 'Line one' },
      { timeSec: 20, text: 'Chorus line' },
      { timeSec: 29.5, text: 'Chorus line' }
    ])

    expect(findActiveLyricIndex(lines, 5, 0)).toBe(-1)
    expect(findActiveLyricIndex(lines, 12, 0)).toBe(0)
    expect(findActiveLyricIndex(lines, 20.1, 0)).toBe(1)
    expect(findActiveLyricIndex(lines, 19.7, 400)).toBe(1)
    expect(formatTimestampLrc(65.25)).toBe('[01:05.25]')
    expect(stripLrcTimestamps('[00:10.00]Hello\n[ti:Title]')).toBe('Hello')
    expect(cleanQueryText('Song Name (Official Music Video) [HD]')).toBe('Song Name')
  })

  it('ranks synced LRCLIB candidates above plain text candidates', () => {
    const best = selectBestLrclibCandidate(
      [
        {
          id: 1,
          trackName: 'Midnight City',
          artistName: 'M83',
          duration: 243,
          plainLyrics: 'Plain only'
        },
        {
          id: 2,
          trackName: 'Midnight City',
          artistName: 'M83',
          duration: 244,
          syncedLyrics: '[00:12.00]Waiting in a car'
        }
      ],
      243,
      'Midnight City',
      'M83'
    )

    expect(best?.id).toBe(2)
  })
})

describe('mobile formatting & filename metadata derivation', () => {
  it('formats durations cleanly', () => {
    expect(formatDuration(0)).toBe('0:00')
    expect(formatDuration(65)).toBe('1:05')
    expect(formatDuration(3661)).toBe('1:01:01')

    expect(formatCollectionDuration(0)).toBe('')
    expect(formatCollectionDuration(45)).toBe('1 min')
    expect(formatCollectionDuration(900)).toBe('15 min')
    expect(formatCollectionDuration(3600)).toBe('1h')
    expect(formatCollectionDuration(5100)).toBe('1h 25m')
  })

  it('derives artist and title from "Artist - Title" filenames when tags are missing', () => {
    expect(deriveTrackMetadataFromFilename('D12, 50 Cent - Rap Game.mp3')).toEqual({
      title: 'Rap Game',
      artist: 'D12, 50 Cent',
      album: 'Local Library'
    })

    expect(
      deriveTrackMetadataFromFilename('raw_file.flac', 'Custom Title', 'Custom Artist', 'Album X')
    ).toEqual({
      title: 'Custom Title',
      artist: 'Custom Artist',
      album: 'Album X'
    })
  })

  it('infers audio MIME types and sanitizes shared filenames', () => {
    expect(inferAudioMimeType('song.mp3')).toBe('audio/mpeg')
    expect(inferAudioMimeType('track.flac')).toBe('audio/flac')
    expect(inferAudioMimeType('track.m4a')).toBe('audio/mp4')
    expect(inferAudioMimeType('no_ext', 'Opus')).toBe('audio/opus')
    expect(inferAudioMimeType('no_ext')).toBe('audio/*')

    expect(buildSafeShareFilename('Artist / Song?.mp3', 'Song')).toBe('Artist _ Song_.mp3')
    expect(buildSafeShareFilename('untitled', 'My Track', 'flac')).toBe('untitled.flac')
  })
})
