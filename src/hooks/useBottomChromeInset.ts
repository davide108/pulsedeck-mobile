import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { usePlayerStore } from '../store/usePlayerStore'

/**
 * Computes bottom scroll padding so scrollable content clears the floating
 * MorphingTabBar dock and MiniPlayerBar (when playback is active).
 */
export function useBottomChromeInset(extra = 16): number {
  const insets = useSafeAreaInsets()
  const hasActiveTrack = usePlayerStore((s) => Boolean(s.activeTrack))
  return Math.max(insets.bottom, 10) + 74 + (hasActiveTrack ? 76 : 0) + extra
}
