import * as Haptics from 'expo-haptics'
import { usePlayerStore } from '../store/usePlayerStore'

function isHapticsActive(): boolean {
  try {
    return usePlayerStore.getState().hapticsEnabled
  } catch {
    return false
  }
}

/**
 * Fires a subtle impact haptic for likes, secondary transport actions, and dismissals.
 */
export function triggerLightHaptic(): void {
  if (!isHapticsActive()) return
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {})
  } catch {
    // Ignore unsupported platform haptic failures
  }
}

/**
 * Fires a crisp selection tick for tab switches, chips, and segmented toggles.
 */
export function triggerSelectionHaptic(): void {
  if (!isHapticsActive()) return
  try {
    void Haptics.selectionAsync().catch(() => {})
  } catch {
    // Ignore unsupported platform haptic failures
  }
}

/**
 * Fires a medium impact haptic for primary actions or long-press / scrub commits.
 */
export function triggerMediumHaptic(): void {
  if (!isHapticsActive()) return
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {})
  } catch {
    // Ignore unsupported platform haptic failures
  }
}
