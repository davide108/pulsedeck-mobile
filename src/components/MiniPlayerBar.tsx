import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { memo, useCallback, useEffect } from 'react'
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { triggerLightHaptic, triggerMediumHaptic } from '../shared/haptics'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'
import { ScalePressButton } from './ScalePressButton'

interface MiniPlayerProgressBarProps {
  trackDuration: number
  color: string
  reducedMotion: boolean
}

const MiniPlayerProgressBar = memo(function MiniPlayerProgressBar({
  trackDuration,
  color,
  reducedMotion
}: MiniPlayerProgressBarProps) {
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)

  const trackWidth = useSharedValue(0)
  const progressRatio = useSharedValue(0)

  const totalSec = duration > 0 ? duration : trackDuration
  const nextProgress =
    totalSec > 0 && Number.isFinite(currentTime)
      ? Math.min(1, Math.max(0, currentTime / totalSec))
      : 0

  useEffect(() => {
    if (reducedMotion) {
      progressRatio.value = nextProgress
    } else {
      progressRatio.value = withTiming(nextProgress, { duration: 220 })
    }
  }, [nextProgress, progressRatio, reducedMotion])

  const progressAnimatedStyle = useAnimatedStyle(() => ({
    width: trackWidth.value > 0 ? progressRatio.value * trackWidth.value : 0
  }))

  const handleLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const w = e.nativeEvent.layout.width
      if (w > 0) trackWidth.value = w
    },
    [trackWidth]
  )

  return (
    <View onLayout={handleLayout} style={styles.progressTrack}>
      <Animated.View
        style={[
          styles.progressFill,
          { backgroundColor: color },
          progressAnimatedStyle
        ]}
      />
    </View>
  )
})

/**
 * Floating Mini-Player pill with UI-thread horizontal track swipe (next/prev),
 * vertical swipe gestures (up to expand, down to dismiss), and animated progress bar.
 */
export function MiniPlayerBar() {
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const resolvedPalette = usePlayerStore((s) => s.resolvedPalette)
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause)
  const skipNext = usePlayerStore((s) => s.skipNext)
  const skipPrevious = usePlayerStore((s) => s.skipPrevious)
  const stopPlayback = usePlayerStore((s) => s.stopPlayback)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const reducedMotion = useReducedMotion()

  const cardScale = useSharedValue(1)
  const translateX = useSharedValue(0)
  const translateY = useSharedValue(0)
  const dragAxis = useSharedValue(0) // 0: none, 1: horizontal, 2: vertical
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)

  useEffect(() => {
    reducedMotionSV.value = reducedMotion ? 1 : 0
  }, [reducedMotion, reducedMotionSV])

  const handleSwipeNext = useCallback(() => {
    triggerLightHaptic()
    void skipNext('manual-next')
  }, [skipNext])

  const handleSwipePrev = useCallback(() => {
    triggerLightHaptic()
    void skipPrevious()
  }, [skipPrevious])

  const handleSwipeOpen = useCallback(() => {
    triggerLightHaptic()
    setNowPlayingOpen(true)
  }, [setNowPlayingOpen])

  const handleSwipeDismiss = useCallback(() => {
    triggerMediumHaptic()
    void stopPlayback()
  }, [stopPlayback])

  const panGesture = usePanGesture({
    activeOffsetX: [-14, 14],
    activeOffsetY: [-14, 14],
    onUpdate: (e) => {
      'worklet'
      if (dragAxis.value === 0) {
        if (Math.abs(e.translationX) >= Math.abs(e.translationY)) {
          dragAxis.value = 1
        } else {
          dragAxis.value = 2
        }
      }

      if (dragAxis.value === 1) {
        translateX.value = Math.max(-34, Math.min(34, e.translationX * 0.3))
        translateY.value = 0
      } else {
        translateY.value = Math.max(-14, Math.min(20, e.translationY * 0.28))
        translateX.value = 0
      }
    },
    onDeactivate: (e) => {
      'worklet'
      if (!e.canceled) {
        if (dragAxis.value === 1) {
          if (e.translationX < -60 || e.velocityX < -500) {
            scheduleOnRN(handleSwipeNext)
          } else if (e.translationX > 60 || e.velocityX > 500) {
            scheduleOnRN(handleSwipePrev)
          }
        } else if (dragAxis.value === 2) {
          if (e.translationY < -34 || e.velocityY < -420) {
            scheduleOnRN(handleSwipeOpen)
          } else if (e.translationY > 46 || e.velocityY > 520) {
            scheduleOnRN(handleSwipeDismiss)
          }
        }
      }

      dragAxis.value = 0
      if (reducedMotionSV.value === 1) {
        translateX.value = 0
        translateY.value = 0
      } else {
        const settle = { duration: 170, easing: Easing.out(Easing.cubic) }
        translateX.value = withTiming(0, settle)
        translateY.value = withTiming(0, settle)
      }
    }
  })

  const outerAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: cardScale.value },
      { translateY: translateY.value }
    ]
  }))

  const contentAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }]
  }))

  const prevHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(translateX.value, [8, 36], [0, 0.9], Extrapolation.CLAMP)
  }))

  const nextHintStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-translateX.value, [8, 36], [0, 0.9], Extrapolation.CLAMP)
  }))

  if (!activeTrack) return null

  const handleCardPressIn = () => {
    if (reducedMotion) return
    cardScale.value = withSpring(0.985, { damping: 22, stiffness: 400 })
  }

  const handleCardPressOut = () => {
    if (reducedMotion) {
      cardScale.value = 1
      return
    }
    cardScale.value = withSpring(1, { damping: 18, stiffness: 280 })
  }

  return (
    <View style={styles.wrapper}>
      <GestureDetector gesture={panGesture}>
        <Animated.View style={outerAnimatedStyle}>
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              setNowPlayingOpen(true)
            }}
            onPressIn={handleCardPressIn}
            onPressOut={handleCardPressOut}
            accessibilityRole="button"
            accessibilityLabel={`Now playing ${activeTrack.title} by ${activeTrack.artist}. Tap to open player, swipe left or right to skip`}
            style={[
              styles.card,
              {
                borderColor: resolvedPalette.border,
                shadowColor: resolvedPalette.primary
              }
            ]}
          >
            {/* Adaptive glass tint & specular sheen */}
            <LinearGradient
              colors={[resolvedPalette.softBg, 'rgba(255, 255, 255, 0.02)', 'rgba(9, 10, 15, 0.24)']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <LinearGradient
              colors={['rgba(255, 255, 255, 0.11)', 'rgba(255, 255, 255, 0.0)']}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 0.55 }}
              style={StyleSheet.absoluteFill}
              pointerEvents="none"
            />
            <View style={styles.topHighlight} pointerEvents="none" />

            {/* Swipe-skip directional cues */}
            <Animated.View pointerEvents="none" style={[styles.hintLeft, prevHintStyle]}>
              <Ionicons name="play-skip-back" size={16} color={resolvedPalette.glow} />
            </Animated.View>
            <Animated.View pointerEvents="none" style={[styles.hintRight, nextHintStyle]}>
              <Ionicons name="play-skip-forward" size={16} color={resolvedPalette.glow} />
            </Animated.View>

            <Animated.View style={[styles.content, contentAnimatedStyle]}>
              <ArtworkThumb
                artworkUri={activeTrack.artworkUri}
                seed={`${activeTrack.artist}:${activeTrack.title}`}
                size={42}
                radius={10}
              />

              <View style={styles.info}>
                <Text numberOfLines={1} style={styles.title}>
                  {activeTrack.title}
                </Text>
                <Text numberOfLines={1} style={styles.artist}>
                  {activeTrack.artist}
                </Text>
              </View>

              <View style={styles.controls}>
                <ScalePressButton
                  onPress={(e) => {
                    e.stopPropagation()
                    triggerLightHaptic()
                    void toggleTrackLike(activeTrack.id)
                  }}
                  pulseTrigger={activeTrack.isLiked}
                  accessibilityLabel={activeTrack.isLiked ? 'Unlike song' : 'Like song'}
                  style={styles.btn}
                >
                  <Ionicons
                    name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                    size={20}
                    color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
                  />
                </ScalePressButton>

                <ScalePressButton
                  onPress={(e) => {
                    e.stopPropagation()
                    triggerLightHaptic()
                    void togglePlayPause()
                  }}
                  accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                  style={[
                    styles.playBtn,
                    {
                      backgroundColor: resolvedPalette.primary,
                      shadowColor: resolvedPalette.primary
                    }
                  ]}
                >
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={18}
                    color={resolvedPalette.onPrimary}
                    style={isPlaying ? undefined : { marginLeft: 2 }}
                  />
                </ScalePressButton>

                <ScalePressButton
                  onPress={(e) => {
                    e.stopPropagation()
                    triggerLightHaptic()
                    void skipNext('manual-next')
                  }}
                  accessibilityLabel="Next track"
                  style={styles.btn}
                >
                  <Ionicons name="play-skip-forward" size={20} color={THEME.text} />
                </ScalePressButton>
              </View>
            </Animated.View>

            <MiniPlayerProgressBar
              trackDuration={activeTrack.duration}
              color={resolvedPalette.glow}
              reducedMotion={reducedMotion}
            />
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 14,
    paddingBottom: 8,
    backgroundColor: 'transparent'
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    backgroundColor: THEME.glassElevated,
    overflow: 'hidden',
    position: 'relative',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 8
  },
  topHighlight: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: THEME.glassHighlight
  },
  hintLeft: {
    position: 'absolute',
    left: 14,
    top: 0,
    bottom: 2.5,
    justifyContent: 'center'
  },
  hintRight: {
    position: 'absolute',
    right: 14,
    top: 0,
    bottom: 2.5,
    justifyContent: 'center'
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 10
  },
  info: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  artist: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 1
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  btn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 19
  },
  playBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)'
  },
  progressFill: {
    height: '100%'
  }
})
