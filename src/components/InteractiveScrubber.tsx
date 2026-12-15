import { useCallback, useEffect, useState } from 'react'
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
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
import { formatDuration } from '../shared/format'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import type { ResolvedThemePalette } from '../shared/types'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'

interface InteractiveScrubberProps {
  currentTime: number
  duration: number
  palette: ResolvedThemePalette
  compact?: boolean
  onSeek: (seconds: number) => void
  onScrubStateChange?: (scrubbing: boolean) => void
}

const PILL_WIDTH = 58

/**
 * UI-thread gesture scrubber that expands on touch with a floating timestamp preview
 * and synchronized tabular-nums timecodes.
 */
export function InteractiveScrubber({
  currentTime,
  duration,
  palette,
  compact = false,
  onSeek,
  onScrubStateChange
}: InteractiveScrubberProps) {
  const reducedMotion = useReducedMotion()
  const [scrubActive, setScrubActive] = useState(false)
  const [previewSec, setPreviewSec] = useState<number | null>(null)
  const [showRemaining, setShowRemaining] = useState(false)

  const totalSec = duration > 0 && Number.isFinite(duration) ? duration : 0
  const safeCurrent =
    totalSec > 0 && Number.isFinite(currentTime)
      ? Math.min(totalSec, Math.max(0, currentTime))
      : 0

  const trackWidth = useSharedValue(0)
  const totalSecSV = useSharedValue(totalSec)
  const isScrubbing = useSharedValue(0)
  const scrubRatio = useSharedValue(0)
  const progressRatio = useSharedValue(totalSec > 0 ? safeCurrent / totalSec : 0)
  const lastReportedSec = useSharedValue(-1)
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    totalSecSV.value = totalSec
  }, [totalSec, totalSecSV])

  useEffect(() => {
    reducedMotionSV.value = reducedMotion ? 1 : 0
  }, [reducedMotion, reducedMotionSV])

  useEffect(() => {
    const nextRatio = totalSec > 0 ? safeCurrent / totalSec : 0
    if (reducedMotion) {
      progressRatio.value = nextRatio
    } else {
      progressRatio.value = withTiming(nextRatio, { duration: 140 })
    }
  }, [progressRatio, reducedMotion, safeCurrent, totalSec])

  const handleScrubStart = useCallback(
    (sec: number) => {
      triggerLightHaptic()
      setScrubActive(true)
      setPreviewSec(sec)
      onScrubStateChange?.(true)
    },
    [onScrubStateChange]
  )

  const handleScrubPreview = useCallback((sec: number) => {
    setPreviewSec(sec)
  }, [])

  const handleScrubCommit = useCallback(
    (targetSec: number, canceled: boolean) => {
      setScrubActive(false)
      setPreviewSec(null)
      onScrubStateChange?.(false)
      if (!canceled) {
        triggerSelectionHaptic()
        onSeek(targetSec)
      }
    },
    [onScrubStateChange, onSeek]
  )

  const handleTapSeek = useCallback(
    (targetSec: number) => {
      triggerSelectionHaptic()
      onSeek(targetSec)
    },
    [onSeek]
  )

  const panGesture = usePanGesture({
    minDistance: 0,
    activeOffsetX: [-4, 4],
    failOffsetY: [-32, 32],
    shouldCancelWhenOutside: false,
    onActivate: (e) => {
      'worklet'
      const w = trackWidth.value
      const dur = totalSecSV.value
      if (w <= 0 || dur <= 0) return
      const ratio = Math.min(1, Math.max(0, e.x / w))
      const sec = Math.round(ratio * dur)
      isScrubbing.value = 1
      scrubRatio.value = ratio
      lastReportedSec.value = sec
      scheduleOnRN(handleScrubStart, sec)
    },
    onUpdate: (e) => {
      'worklet'
      const w = trackWidth.value
      const dur = totalSecSV.value
      if (w <= 0 || dur <= 0) return
      const ratio = Math.min(1, Math.max(0, e.x / w))
      scrubRatio.value = ratio
      const sec = Math.round(ratio * dur)
      if (sec !== lastReportedSec.value) {
        lastReportedSec.value = sec
        scheduleOnRN(handleScrubPreview, sec)
      }
    },
    onDeactivate: (e) => {
      'worklet'
      const w = trackWidth.value
      const dur = totalSecSV.value
      const ratio =
        w > 0 ? Math.min(1, Math.max(0, e.x / w)) : scrubRatio.value
      isScrubbing.value = 0
      lastReportedSec.value = -1
      if (!e.canceled && dur > 0) {
        progressRatio.value = ratio
      }
      scheduleOnRN(handleScrubCommit, ratio * dur, Boolean(e.canceled))
    }
  })

  const tapGesture = useTapGesture({
    maxDeltaX: 6,
    maxDeltaY: 14,
    onDeactivate: (e) => {
      'worklet'
      if (e.canceled) return
      const w = trackWidth.value
      const dur = totalSecSV.value
      if (w <= 0 || dur <= 0) return
      const ratio = Math.min(1, Math.max(0, e.x / w))
      progressRatio.value = ratio
      scheduleOnRN(handleTapSeek, ratio * dur)
    }
  })

  const composedGesture = useCompetingGestures(panGesture, tapGesture)

  const baseHeight = compact ? 3.5 : 4.5
  const activeHeight = compact ? 7.5 : 9
  const thumbSize = compact ? 10 : 12

  const trackAnimatedStyle = useAnimatedStyle(() => {
    const targetH = isScrubbing.value === 1 ? activeHeight : baseHeight
    return {
      height: reducedMotionSV.value === 1
        ? targetH
        : withSpring(targetH, { damping: 18, stiffness: 320 })
    }
  })

  const fillAnimatedStyle = useAnimatedStyle(() => {
    const ratio = isScrubbing.value === 1 ? scrubRatio.value : progressRatio.value
    const clamped = Math.min(1, Math.max(0, ratio))
    return {
      width: trackWidth.value > 0 ? clamped * trackWidth.value : 0
    }
  })

  const thumbAnimatedStyle = useAnimatedStyle(() => {
    const w = trackWidth.value
    const ratio = isScrubbing.value === 1 ? scrubRatio.value : progressRatio.value
    const clamped = Math.min(1, Math.max(0, ratio))
    const rawX = clamped * w - thumbSize / 2
    const translateX = w > thumbSize ? Math.min(w - thumbSize, Math.max(0, rawX)) : 0
    const targetScale = isScrubbing.value === 1 ? 1.45 : 1
    return {
      transform: [
        { translateX },
        {
          scale:
            reducedMotionSV.value === 1
              ? targetScale
              : withSpring(targetScale, { damping: 18, stiffness: 340 })
        }
      ]
    }
  })

  const pillAnimatedStyle = useAnimatedStyle(() => {
    const w = trackWidth.value
    const ratio = isScrubbing.value === 1 ? scrubRatio.value : progressRatio.value
    const clamped = Math.min(1, Math.max(0, ratio))
    const rawX = clamped * w - PILL_WIDTH / 2
    const translateX = w > PILL_WIDTH ? Math.min(w - PILL_WIDTH, Math.max(0, rawX)) : 0
    const visible = isScrubbing.value === 1
    return {
      opacity:
        reducedMotionSV.value === 1
          ? visible
            ? 1
            : 0
          : withTiming(visible ? 1 : 0, { duration: 110 }),
      transform: [
        { translateX },
        {
          scale:
            reducedMotionSV.value === 1
              ? visible
                ? 1
                : 0.9
              : withSpring(visible ? 1 : 0.88, { damping: 20, stiffness: 360 })
        }
      ]
    }
  })

  const displaySec = previewSec ?? safeCurrent
  const remainingSec = Math.max(0, totalSec - displaySec)

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width
    if (w > 0) {
      trackWidth.value = w
    }
  }

  return (
    <View
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel="Playback position"
      accessibilityValue={{
        min: 0,
        max: Math.round(totalSec),
        now: Math.round(displaySec),
        text: `${formatDuration(displaySec)} of ${formatDuration(totalSec)}`
      }}
      accessibilityActions={[
        { name: 'increment', label: 'Seek forward 10 seconds' },
        { name: 'decrement', label: 'Seek back 10 seconds' }
      ]}
      onAccessibilityAction={(event) => {
        if (totalSec <= 0) return
        if (event.nativeEvent.actionName === 'increment') {
          onSeek(Math.min(totalSec, safeCurrent + 10))
        } else if (event.nativeEvent.actionName === 'decrement') {
          onSeek(Math.max(0, safeCurrent - 10))
        }
      }}
      style={styles.root}
    >
      <GestureDetector gesture={composedGesture}>
        <View
          onLayout={handleLayout}
          style={[styles.touchArea, compact && styles.touchAreaCompact]}
        >
          <Animated.View
            pointerEvents="none"
            style={[
              styles.scrubPill,
              {
                backgroundColor: THEME.dockBg,
                borderColor: palette.border
              },
              pillAnimatedStyle
            ]}
          >
            <Text style={[styles.scrubPillText, { color: palette.glow }]}>
              {formatDuration(displaySec)}
            </Text>
          </Animated.View>

          <View style={styles.barFrame}>
            <Animated.View style={[styles.track, trackAnimatedStyle]}>
              <Animated.View
                style={[
                  styles.fill,
                  { backgroundColor: palette.glow },
                  fillAnimatedStyle
                ]}
              />
            </Animated.View>
            <Animated.View
              style={[
                styles.thumb,
                {
                  width: thumbSize,
                  height: thumbSize,
                  borderRadius: thumbSize / 2,
                  backgroundColor: palette.glow,
                  shadowColor: palette.glow
                },
                thumbAnimatedStyle
              ]}
            />
          </View>
        </View>
      </GestureDetector>

      <View style={[styles.timeRow, compact && styles.timeRowCompact]}>
        <Text
          style={[
            styles.timeText,
            scrubActive && { color: palette.glow, fontWeight: '700' }
          ]}
        >
          {formatDuration(displaySec)}
        </Text>
        <Pressable
          onPress={() => {
            triggerSelectionHaptic()
            setShowRemaining((v) => !v)
          }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={
            showRemaining
              ? `Remaining time ${formatDuration(remainingSec)}. Tap for total duration`
              : `Total duration ${formatDuration(totalSec)}. Tap for remaining time`
          }
        >
          <Text style={styles.timeText}>
            {showRemaining ? `-${formatDuration(remainingSec)}` : formatDuration(totalSec)}
          </Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    width: '100%'
  },
  touchArea: {
    paddingTop: 18,
    paddingBottom: 8,
    justifyContent: 'center',
    position: 'relative'
  },
  touchAreaCompact: {
    paddingTop: 12,
    paddingBottom: 6
  },
  scrubPill: {
    position: 'absolute',
    top: -12,
    left: 0,
    width: PILL_WIDTH,
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scrubPillText: {
    fontFamily: FONT_FAMILY,
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  barFrame: {
    width: '100%',
    height: 22,
    justifyContent: 'center',
    position: 'relative'
  },
  track: {
    width: '100%',
    borderRadius: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    overflow: 'hidden',
    justifyContent: 'center'
  },
  fill: {
    height: '100%',
    borderRadius: 6
  },
  thumb: {
    position: 'absolute',
    left: 0,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 4
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8
  },
  timeRowCompact: {
    marginBottom: 4
  },
  timeText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums']
  }
})
