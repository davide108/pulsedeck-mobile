import { useCallback, useEffect, useState } from 'react'
import { StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import {
  GestureDetector,
  useCompetingGestures,
  usePanGesture,
  useTapGesture
} from 'react-native-gesture-handler'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { ALPHABET_BUCKETS, resolveNearestLetterIndex } from '../shared/alphabetIndex'
import { triggerSelectionHaptic } from '../shared/haptics'
import type { ResolvedThemePalette } from '../shared/types'
import { FONT_FAMILY, THEME } from '../theme/colors'

interface AlphabetRailProps {
  indexMap: Record<string, number>
  palette: ResolvedThemePalette
  bottomInset?: number
  onSelectIndex: (index: number) => void
}

const BUCKET_COUNT = ALPHABET_BUCKETS.length
const BUBBLE_SIZE = 54

/**
 * Tactile right-edge A–Z fast-scroll rail with floating letter preview bubble
 * and nearest-bucket jump fallback.
 */
export function AlphabetRail({
  indexMap,
  palette,
  bottomInset = 16,
  onSelectIndex
}: AlphabetRailProps) {
  const reducedMotion = useReducedMotion()
  const [activeLetter, setActiveLetter] = useState<string | null>(null)

  const railHeight = useSharedValue(0)
  const isDragging = useSharedValue(0)
  const dragY = useSharedValue(0)
  const activeBucketIdx = useSharedValue(-1)
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    reducedMotionSV.value = reducedMotion ? 1 : 0
  }, [reducedMotion, reducedMotionSV])

  const handleBucketSelect = useCallback(
    (bucketIdx: number, isTap = false) => {
      const letter = ALPHABET_BUCKETS[bucketIdx]
      if (!letter) return
      setActiveLetter(letter)
      triggerSelectionHaptic()
      const resolved = resolveNearestLetterIndex(indexMap, letter)
      if (resolved !== null) {
        onSelectIndex(resolved)
      }
      if (isTap) {
        setTimeout(() => setActiveLetter(null), 180)
      }
    },
    [indexMap, onSelectIndex]
  )

  const handleDragEnd = useCallback(() => {
    setActiveLetter(null)
  }, [])

  const panGesture = usePanGesture({
    minDistance: 0,
    activeOffsetY: [-2, 2],
    shouldCancelWhenOutside: false,
    onActivate: (e) => {
      'worklet'
      const h = railHeight.value
      if (h <= 0) return
      const clampedY = Math.min(h, Math.max(0, e.y))
      const idx = Math.min(BUCKET_COUNT - 1, Math.max(0, Math.floor((clampedY / h) * BUCKET_COUNT)))
      isDragging.value = 1
      dragY.value = clampedY
      activeBucketIdx.value = idx
      scheduleOnRN(handleBucketSelect, idx, false)
    },
    onUpdate: (e) => {
      'worklet'
      const h = railHeight.value
      if (h <= 0) return
      const clampedY = Math.min(h, Math.max(0, e.y))
      const idx = Math.min(BUCKET_COUNT - 1, Math.max(0, Math.floor((clampedY / h) * BUCKET_COUNT)))
      dragY.value = clampedY
      if (idx !== activeBucketIdx.value) {
        activeBucketIdx.value = idx
        scheduleOnRN(handleBucketSelect, idx, false)
      }
    },
    onDeactivate: () => {
      'worklet'
      isDragging.value = 0
      activeBucketIdx.value = -1
      scheduleOnRN(handleDragEnd)
    },
    onFinalize: () => {
      'worklet'
      if (isDragging.value === 1) {
        isDragging.value = 0
        activeBucketIdx.value = -1
        scheduleOnRN(handleDragEnd)
      }
    }
  })

  const tapGesture = useTapGesture({
    maxDeltaX: 12,
    maxDeltaY: 8,
    onDeactivate: (e) => {
      'worklet'
      if (e.canceled) return
      const h = railHeight.value
      if (h <= 0) return
      const clampedY = Math.min(h, Math.max(0, e.y))
      const idx = Math.min(BUCKET_COUNT - 1, Math.max(0, Math.floor((clampedY / h) * BUCKET_COUNT)))
      dragY.value = clampedY
      scheduleOnRN(handleBucketSelect, idx, true)
    }
  })

  const composed = useCompetingGestures(panGesture, tapGesture)

  const bubbleAnimatedStyle = useAnimatedStyle(() => {
    const h = railHeight.value
    const maxY = Math.max(0, h - BUBBLE_SIZE)
    const translateY = Math.min(maxY, Math.max(0, dragY.value - BUBBLE_SIZE / 2))
    const visible = isDragging.value === 1
    return {
      opacity:
        reducedMotionSV.value === 1
          ? visible
            ? 1
            : 0
          : withTiming(visible ? 1 : 0, { duration: 110 }),
      transform: [
        { translateY },
        {
          scale:
            reducedMotionSV.value === 1
              ? visible
                ? 1
                : 0.9
              : withSpring(visible ? 1 : 0.85, { damping: 20, stiffness: 360 })
        }
      ]
    }
  })

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height
    if (h > 0) railHeight.value = h
  }

  return (
    <View
      pointerEvents="box-none"
      importantForAccessibility="no-hide-descendants"
      style={[styles.host, { bottom: bottomInset }]}
    >
      <View style={styles.railAnchor}>
        <Animated.View
          pointerEvents="none"
          style={[
            styles.bubble,
            {
              backgroundColor: THEME.dockBg,
              borderColor: palette.border,
              shadowColor: palette.primary
            },
            bubbleAnimatedStyle
          ]}
        >
          <Text style={[styles.bubbleText, { color: palette.glow }]}>
            {activeLetter ?? ''}
          </Text>
        </Animated.View>

        <GestureDetector gesture={composed}>
          <View onLayout={handleLayout} style={styles.rail}>
            {ALPHABET_BUCKETS.map((letter) => {
              const populated = indexMap[letter] !== undefined
              const isSelected = activeLetter === letter
              return (
                <Text
                  key={letter}
                  style={[
                    styles.letter,
                    !populated && styles.letterEmpty,
                    isSelected && { color: palette.glow, fontWeight: '800' }
                  ]}
                >
                  {letter}
                </Text>
              )
            })}
          </View>
        </GestureDetector>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: 4,
    right: 2,
    width: 24,
    justifyContent: 'center',
    alignItems: 'center'
  },
  railAnchor: {
    width: 24,
    maxHeight: '100%',
    position: 'relative',
    alignItems: 'center'
  },
  rail: {
    width: 24,
    paddingVertical: 6,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 1
  },
  letter: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 9.5,
    fontWeight: '700',
    lineHeight: 12.5,
    textAlign: 'center'
  },
  letterEmpty: {
    opacity: 0.28
  },
  bubble: {
    position: 'absolute',
    right: 34,
    top: 0,
    width: BUBBLE_SIZE,
    height: BUBBLE_SIZE,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.35,
    shadowRadius: 14,
    elevation: 10
  },
  bubbleText: {
    fontFamily: FONT_FAMILY,
    fontSize: 24,
    fontWeight: '800'
  }
})
