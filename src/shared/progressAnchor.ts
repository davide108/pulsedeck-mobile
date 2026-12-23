export interface ProgressAnchorCheckInput {
  pending: boolean
  isMutatingQueue: boolean
  nowMs: number
  notBeforeMs: number
  isPlaying: boolean
  isLoaded: boolean
  isBuffering: boolean
  duration: number
  currentTime: number
}

/**
 * Returns true when a pending Android MediaSession progress-anchor sync is ready
 * to fire on a live playback status tick.
 */
export function shouldTriggerProgressAnchorSync(input: ProgressAnchorCheckInput): boolean {
  if (!input.pending || input.isMutatingQueue) return false
  if (input.nowMs < input.notBeforeMs) return false
  if (!input.isPlaying || !input.isLoaded || input.isBuffering) return false
  if (!Number.isFinite(input.duration) || input.duration <= 0) return false
  if (!Number.isFinite(input.currentTime) || input.currentTime < 0) return false
  return true
}

/**
 * Picks the seek target for re-anchoring Android's MediaSession PlaybackState.
 * - Near track start (< 0.8s): snap cleanly to 0s.
 * - Delayed wakeup (>= 0.8s, e.g. screen off / Doze): seek to current position
 *   so SystemUI and Bluetooth AVRCP get a fresh anchor without restarting the track.
 */
export function resolveProgressAnchorSeekTarget(currentTime: number): number {
  if (!Number.isFinite(currentTime) || currentTime < 0.8) {
    return 0
  }
  return currentTime
}

/**
 * Detects a native ExoPlayer REPEAT_MODE_ONE loop where the track wraps back to
 * the beginning without emitting a `trackChanged` event.
 */
export function didRepeatOneWrapAround(
  prevTime: number,
  nextTime: number,
  duration: number
): boolean {
  if (
    !Number.isFinite(prevTime) ||
    !Number.isFinite(nextTime) ||
    !Number.isFinite(duration)
  ) {
    return false
  }
  if (duration < 5) return false
  const nearEndThreshold = Math.max(4, duration - 4)
  return prevTime >= nearEndThreshold && nextTime >= 0 && nextTime < 2 && prevTime - nextTime >= 4
}
