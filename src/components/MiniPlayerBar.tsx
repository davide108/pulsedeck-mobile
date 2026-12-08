import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useRef, type ReactNode } from 'react'
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

interface SpringActionButtonProps {
  onPress: (e: GestureResponderEvent) => void
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
  pulseTrigger?: boolean
  reducedMotion?: boolean
  children: ReactNode
}

function SpringActionButton({
  onPress,
  style,
  accessibilityLabel,
  pulseTrigger,
  reducedMotion = false,
  children
}: SpringActionButtonProps) {
  const scale = useRef(new Animated.Value(1)).current
  const prevPulse = useRef(pulseTrigger)

  useEffect(() => {
    if (pulseTrigger !== undefined && pulseTrigger !== prevPulse.current) {
      prevPulse.current = pulseTrigger
      if (pulseTrigger && !reducedMotion) {
        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1.24,
            useNativeDriver: true,
            speed: 36,
            bounciness: 12
          }),
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: true,
            speed: 24,
            bounciness: 10
          })
        ]).start()
      }
    }
  }, [pulseTrigger, reducedMotion, scale])

  const handlePressIn = () => {
    if (reducedMotion) return
    Animated.spring(scale, {
      toValue: 0.86,
      useNativeDriver: true,
      speed: 45,
      bounciness: 6
    }).start()
  }

  const handlePressOut = () => {
    if (reducedMotion) return
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 26,
      bounciness: 10
    }).start()
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  )
}

export function MiniPlayerBar() {
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const resolvedPalette = usePlayerStore((s) => s.resolvedPalette)
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause)
  const skipNext = usePlayerStore((s) => s.skipNext)
  const stopPlayback = usePlayerStore((s) => s.stopPlayback)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const reducedMotion = useReducedMotion()

  const cardScale = useRef(new Animated.Value(1)).current

  if (!activeTrack) return null

  const totalSec = duration > 0 ? duration : activeTrack.duration
  const progressPct = totalSec > 0 ? Math.min(100, Math.max(0, (currentTime / totalSec) * 100)) : 0

  const handleCardPressIn = () => {
    if (reducedMotion) return
    Animated.spring(cardScale, {
      toValue: 0.985,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6
    }).start()
  }

  const handleCardPressOut = () => {
    if (reducedMotion) return
    Animated.spring(cardScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8
    }).start()
  }

  return (
    <View style={styles.wrapper}>
      <Animated.View style={{ transform: [{ scale: cardScale }] }}>
        <Pressable
          onPress={() => setNowPlayingOpen(true)}
          onPressIn={handleCardPressIn}
          onPressOut={handleCardPressOut}
          accessibilityRole="button"
          accessibilityLabel={`Now playing ${activeTrack.title} by ${activeTrack.artist}. Tap to open player`}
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

          <View style={styles.content}>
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
              <SpringActionButton
                onPress={(e) => {
                  e.stopPropagation()
                  void toggleTrackLike(activeTrack.id)
                }}
                pulseTrigger={activeTrack.isLiked}
                reducedMotion={reducedMotion}
                accessibilityLabel={activeTrack.isLiked ? 'Unlike song' : 'Like song'}
                style={styles.btn}
              >
                <Ionicons
                  name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                  size={19}
                  color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
                />
              </SpringActionButton>

              <SpringActionButton
                onPress={(e) => {
                  e.stopPropagation()
                  void togglePlayPause()
                }}
                reducedMotion={reducedMotion}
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
                  color="#FFFFFF"
                  style={isPlaying ? undefined : { marginLeft: 2 }}
                />
              </SpringActionButton>

              <SpringActionButton
                onPress={(e) => {
                  e.stopPropagation()
                  void skipNext('manual-next')
                }}
                reducedMotion={reducedMotion}
                accessibilityLabel="Next track"
                style={styles.btn}
              >
                <Ionicons name="play-skip-forward" size={19} color={THEME.text} />
              </SpringActionButton>

              <SpringActionButton
                onPress={(e) => {
                  e.stopPropagation()
                  void stopPlayback()
                }}
                reducedMotion={reducedMotion}
                accessibilityLabel="Stop playback and dismiss player"
                style={styles.btn}
              >
                <Ionicons name="close" size={18} color={THEME.textDim} />
              </SpringActionButton>
            </View>
          </View>

          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${progressPct}%`, backgroundColor: resolvedPalette.glow }
              ]}
            />
          </View>
        </Pressable>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 12,
    paddingBottom: 6,
    backgroundColor: 'transparent'
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    backgroundColor: THEME.glassElevated,
    overflow: 'hidden',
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
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  artist: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 1
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  btn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18
  },
  playBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4
  },
  progressTrack: {
    height: 3,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.1)'
  },
  progressFill: {
    height: '100%'
  }
})
