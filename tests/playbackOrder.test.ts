import { describe, expect, it } from 'vitest'
import {
  buildShuffleOrder,
  moveUpcomingTrackId,
  resolveNormalNextTrack,
  resolveNormalPreviousTrack
} from '../src/shared/playbackOrder'
import type { MobileTrack } from '../src/shared/types'

function makeTrack(id: number): MobileTrack {
  return {
    id,
    folderId: 1,
    uri: `file:///music/${id}.mp3`,
    mediaId: String(id),
    filename: `${id}.mp3`,
    title: `Song ${id}`,
    artist: `Artist ${id}`,
    album: `Album ${id}`,
    albumArtist: null,
    genre: null,
    year: null,
    trackNumber: null,
    codec: null,
    bitrate: null,
    sampleRate: null,
    channels: null,
    fileSize: null,
    duration: 180,
    artworkUri: null,
    addedAt: 1000 + id,
    isLiked: false,
    likedAt: null,
    playCount: 0,
    lastPlayedAt: null
  }
}

describe('mobile playback order', () => {
  it('places currentTrackId first in shuffle order and includes every track once', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3), makeTrack(4)]
    const order = buildShuffleOrder(tracks, 3, () => 0.42)
    expect(order[0]).toBe(3)
    expect([...order].sort((a, b) => a - b)).toEqual([1, 2, 3, 4])
  })

  it('resolves next track sequentially and handles repeat off/all/one', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3)]

    expect(
      resolveNormalNextTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 2,
        shuffle: false,
        repeatMode: 'off',
        reason: 'natural-end'
      }).nextTrack?.id
    ).toBe(3)

    expect(
      resolveNormalNextTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 3,
        shuffle: false,
        repeatMode: 'off',
        reason: 'natural-end'
      }).nextTrack
    ).toBeNull()

    expect(
      resolveNormalNextTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 3,
        shuffle: false,
        repeatMode: 'all',
        reason: 'natural-end'
      }).nextTrack?.id
    ).toBe(1)

    expect(
      resolveNormalNextTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 2,
        shuffle: false,
        repeatMode: 'one',
        reason: 'natural-end'
      }).nextTrack?.id
    ).toBe(2)

    expect(
      resolveNormalNextTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 2,
        shuffle: false,
        repeatMode: 'one',
        reason: 'manual-next'
      }).nextTrack?.id
    ).toBe(3)
  })

  it('prefers history stack on previous track, then walks backward', () => {
    const tracks = [makeTrack(1), makeTrack(2), makeTrack(3)]

    expect(
      resolveNormalPreviousTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 3,
        shuffle: false,
        repeatMode: 'off',
        historyStack: [tracks[0]]
      })
    ).toEqual({ prevTrack: tracks[0], consumedHistory: true })

    expect(
      resolveNormalPreviousTrack({
        orderedTracks: tracks,
        shuffleOrderIds: [],
        currentTrackId: 2,
        shuffle: false,
        repeatMode: 'off',
        historyStack: []
      })
    ).toEqual({ prevTrack: tracks[0], consumedHistory: false })
  })

  it('reorders upcoming track IDs safely without crossing active track or bounds', () => {
    const ids = [1, 2, 3, 4]
    expect(moveUpcomingTrackId(ids, 2, 4, 'up')).toEqual([1, 2, 4, 3])
    expect(moveUpcomingTrackId(ids, 2, 3, 'down')).toEqual([1, 2, 4, 3])
    // Cannot move first upcoming track above activeTrackId (2)
    expect(moveUpcomingTrackId(ids, 2, 3, 'up')).toBe(ids)
    // Cannot move last track past end
    expect(moveUpcomingTrackId(ids, 2, 4, 'down')).toBe(ids)
    // Cannot move active track, already played track, or unknown track
    expect(moveUpcomingTrackId(ids, 2, 2, 'down')).toBe(ids)
    expect(moveUpcomingTrackId(ids, 2, 1, 'down')).toBe(ids)
    expect(moveUpcomingTrackId(ids, 2, 99, 'up')).toBe(ids)
  })
})
