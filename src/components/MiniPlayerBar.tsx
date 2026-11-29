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
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

interface SpringActionButtonProps {
  onPress: (e: GestureResponderEvent) => void
  style?: StyleProp<ViewStyle>
  accessibilityLabel?: string
  pulseTrigger?: boolean
  children: ReactNode
}

function SpringActionButton({
  onPress,
  style,
  accessibilityLabel,
  pulseTrigger,
  children
}: SpringActionButtonProps) {
  const scale = useRef(new Animated.Value(1)).current
  const prevPulse = useRef(pulseTrigger)

  useEffect(() => {
    if (pulseTrigger !== undefined && pulseTrigger !== prevPulse.current) {
      prevPulse.current = pulseTrigger
      if (pulseTrigger) {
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
  }, [pulseTrigger, scale])

  const handlePressIn = () => {
    Animated.spring(scale, {
      toValue: 0.84,
      useNativeDriver: true,
      speed: 45,
      bounciness: 6
    }).start()
  }

  const handlePressOut = () => {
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
      hitSlop={8}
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

  const cardScale = useRef(new Animated.Value(1)).current

  if (!activeTrack) return null

  const totalSec = duration > 0 ? duration : activeTrack.duration
  const progressPct = totalSec > 0 ? Math.min(100, Math.max(0, (currentTime / totalSec) * 100)) : 0

  const handleCardPressIn = () => {
    Animated.spring(cardScale, {
      toValue: 0.985,
      useNativeDriver: true,
      speed: 40,
      bounciness: 6
    }).start()
  }

  const handleCardPressOut = () => {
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
                  size={17}
                  color="#FFFFFF"
                  style={isPlaying ? undefined : { marginLeft: 2 }}
                />
              </SpringActionButton>

              <SpringActionButton
                onPress={(e) => {
                  e.stopPropagation()
                  void skipNext('manual-next')
                }}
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
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: 'transparent'
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: 'rgba(15, 18, 29, 0.82)',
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
    backgroundColor: 'rgba(255, 255, 255, 0.16)'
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
    fontSize: 11.5,
    marginTop: 1
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  btn: {
    width: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16
  },
  playBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 4
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    backgroundColor: 'rgba(255, 255, 255, 0.09)'
  },
  progressFill: {
    height: '100%'
  }
})
