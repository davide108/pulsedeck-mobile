import { useEffect, useState } from 'react'
import {
  AppState,
  StyleSheet,
  View,
  type AppStateStatus,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
  type SharedValue
} from 'react-native-reanimated'
import { useReducedMotion } from '../hooks/useReducedMotion'

interface EqualizerBarsProps {
  isPlaying: boolean
  color: string
  height?: number
  style?: StyleProp<ViewStyle>
}

interface BarConfig {
  rest: number
  min: number
  max: number
  durationMs: number
}

const BARS: readonly [BarConfig, BarConfig, BarConfig] = [
  { rest: 0.42, min: 0.28, max: 1.0, durationMs: 340 },
  { rest: 0.78, min: 0.35, max: 0.95, durationMs: 460 },
  { rest: 0.55, min: 0.25, max: 0.9, durationMs: 390 }
]

interface AnimatedBarProps {
  scaleY: SharedValue<number>
  color: string
  height: number
}

function AnimatedBar({ scaleY, color, height }: AnimatedBarProps) {
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scaleY: scaleY.value }]
  }))

  return (
    <Animated.View
      style={[
        styles.bar,
        { height, backgroundColor: color },
        animatedStyle
      ]}
    />
  )
}

/**
 * UI-thread animated 3-bar equalizer indicator for the active track.
 * Automatically pauses animations when paused, backgrounded, or Reduced Motion is enabled.
 */
export function EqualizerBars({
  isPlaying,
  color,
  height = 13,
  style
}: EqualizerBarsProps) {
  const reducedMotion = useReducedMotion()
  const [appActive, setAppActive] = useState(
    () => AppState.currentState === 'active'
  )

  const bar0 = useSharedValue(BARS[0].rest)
  const bar1 = useSharedValue(BARS[1].rest)
  const bar2 = useSharedValue(BARS[2].rest)

  useEffect(() => {
    const subscription = AppState.addEventListener(
      'change',
      (nextState: AppStateStatus) => {
        setAppActive(nextState === 'active')
      }
    )
    return () => {
      subscription.remove()
    }
  }, [])

  useEffect(() => {
    const values = [bar0, bar1, bar2]
    const shouldAnimate = isPlaying && appActive && !reducedMotion

    if (shouldAnimate) {
      values.forEach((sv, idx) => {
        const cfg = BARS[idx]
        const easing = Easing.inOut(Easing.sin)
        sv.value = cfg.min
        sv.value = withRepeat(
          withSequence(
            withTiming(cfg.max, { duration: cfg.durationMs, easing }),
            withTiming(cfg.min, { duration: cfg.durationMs, easing })
          ),
          -1,
          false
        )
      })
    } else {
      values.forEach((sv, idx) => {
        cancelAnimation(sv)
        const target = BARS[idx].rest
        sv.value = reducedMotion ? target : withTiming(target, { duration: 160 })
      })
    }

    return () => {
      values.forEach((sv) => cancelAnimation(sv))
    }
  }, [appActive, bar0, bar1, bar2, isPlaying, reducedMotion])

  return (
    <View
      accessible={false}
      importantForAccessibility="no-hide-descendants"
      style={[styles.container, { height }, style]}
    >
      <AnimatedBar scaleY={bar0} color={color} height={height} />
      <AnimatedBar scaleY={bar1} color={color} height={height} />
      <AnimatedBar scaleY={bar2} color={color} height={height} />
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2
  },
  bar: {
    width: 2.5,
    borderRadius: 1.5
  }
})
