import { useEffect, useState } from 'react'
import { AccessibilityInfo } from 'react-native'

/**
 * Tracks the OS Reduce Motion / Remove Animations accessibility preference.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false)

  useEffect(() => {
    let mounted = true
    void AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (mounted) setReduced(enabled)
      })
      .catch(() => {
        // Ignore platform errors
      })

    const subscription = AccessibilityInfo.addEventListener(
      'reduceMotionChanged',
      (enabled) => {
        setReduced(enabled)
      }
    )

    return () => {
      mounted = false
      subscription.remove()
    }
  }, [])

  return reduced
}
