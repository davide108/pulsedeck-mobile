import { describe, expect, it } from 'vitest'
import {
  didRepeatOneWrapAround,
  resolveProgressAnchorSeekTarget,
  shouldTriggerProgressAnchorSync
} from '../src/shared/progressAnchor'

describe('Android MediaSession progress anchor helpers', () => {
  it('only triggers when pending, settled, playing, loaded, not buffering, and duration > 0', () => {
    const base = {
      pending: true,
      isMutatingQueue: false,
      nowMs: 1000,
      notBeforeMs: 900,
      isPlaying: true,
      isLoaded: true,
      isBuffering: false,
      duration: 210,
      currentTime: 0.3
    }

    expect(shouldTriggerProgressAnchorSync(base)).toBe(true)
    expect(shouldTriggerProgressAnchorSync({ ...base, pending: false })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, isMutatingQueue: true })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, nowMs: 850 })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, isPlaying: false })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, isLoaded: false })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, isBuffering: true })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, duration: 0 })).toBe(false)
    expect(shouldTriggerProgressAnchorSync({ ...base, currentTime: 3.4 })).toBe(true)
  })

  it('snaps to 0s near track start and preserves current position after delayed wakeups', () => {
    expect(resolveProgressAnchorSeekTarget(0)).toBe(0)
    expect(resolveProgressAnchorSeekTarget(0.25)).toBe(0)
    expect(resolveProgressAnchorSeekTarget(0.79)).toBe(0)
    expect(resolveProgressAnchorSeekTarget(0.8)).toBe(0.8)
    expect(resolveProgressAnchorSeekTarget(2.75)).toBe(2.75)
    expect(resolveProgressAnchorSeekTarget(Number.NaN)).toBe(0)
  })

  it('detects repeat-one wrap-around from near track end back to start', () => {
    expect(didRepeatOneWrapAround(198.5, 0.2, 200)).toBe(true)
    expect(didRepeatOneWrapAround(196, 1.4, 200)).toBe(true)
    // Normal forward playback
    expect(didRepeatOneWrapAround(10, 10.25, 200)).toBe(false)
    // Too early in track to be an end-of-track wrap
    expect(didRepeatOneWrapAround(60, 0.2, 200)).toBe(false)
    // Very short clips (< 5s) ignored
    expect(didRepeatOneWrapAround(3.5, 0.1, 4)).toBe(false)
  })
})
