import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BackHandler,
  Image,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View
} from 'react-native'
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
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { scheduleOnRN } from 'react-native-worklets'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { parseArtistList } from '../shared/artists'
import { triggerLightHaptic, triggerMediumHaptic } from '../shared/haptics'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'
import { InteractiveScrubber } from './InteractiveScrubber'
import { LyricsView } from './LyricsView'
import { NowPlayingDock } from './NowPlayingDock'
import { QueueView } from './QueueView'
import { ScalePressButton } from './ScalePressButton'

/**
 * Full-screen gesture-driven Now Playing sheet with pull-down-to-dismiss,
 * swipeable frameless artwork, expanding-pill scrubber, full-bleed lyrics,
 * interactive queue, and matching Morphing Pill bottom dock.
 */
export function NowPlayingModal() {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const reducedMotion = useReducedMotion()

  const open = usePlayerStore((s) => s.nowPlayingOpen)
  const viewMode = usePlayerStore((s) => s.nowPlayingView)
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const queueTracks = usePlayerStore((s) => s.queueTracks)
  const shuffleOrderIds = usePlayerStore((s) => s.shuffleOrderIds)
  const historyStack = usePlayerStore((s) => s.historyStack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const shuffle = usePlayerStore((s) => s.shuffle)
  const repeatMode = usePlayerStore((s) => s.repeatMode)
  const resolvedPalette = usePlayerStore((s) => s.resolvedPalette)
  const lyricsState = usePlayerStore((s) => s.lyricsState)

  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause)
  const skipNext = usePlayerStore((s) => s.skipNext)
  const skipPrevious = usePlayerStore((s) => s.skipPrevious)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const seekTo = usePlayerStore((s) => s.seekTo)
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle)
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode)
  const playFromQueueIndex = usePlayerStore((s) => s.playFromQueueIndex)
  const removeFromQueueAt = usePlayerStore((s) => s.removeFromQueueAt)
  const moveUpcomingTrack = usePlayerStore((s) => s.moveUpcomingTrack)
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue)
  const loadLyricsForTrack = usePlayerStore((s) => s.loadLyricsForTrack)
  const adjustLyricsOffset = usePlayerStore((s) => s.adjustLyricsOffset)

  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)

  const [shouldRender, setShouldRender] = useState(open)

  const sheetTranslateY = useSharedValue(open ? 0 : windowHeight)
  const windowHeightSV = useSharedValue(windowHeight)
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)
  const artworkScale = useSharedValue(isPlaying ? 1 : 0.89)
  const artworkTranslateX = useSharedValue(0)
  const playBtnRadius = useSharedValue(isPlaying ? 24 : 36)

  useEffect(() => {
    windowHeightSV.value = windowHeight
  }, [windowHeight, windowHeightSV])

  useEffect(() => {
    reducedMotionSV.value = reducedMotion ? 1 : 0
  }, [reducedMotion, reducedMotionSV])

  const finishClose = useCallback(() => {
    if (!usePlayerStore.getState().nowPlayingOpen) {
      setShouldRender(false)
    }
  }, [])

  useEffect(() => {
    if (open) {
      setShouldRender(true)
      if (reducedMotion) {
        sheetTranslateY.value = 0
      } else {
        // Only start from offscreen if sheet was completely dismissed
        if (sheetTranslateY.value >= windowHeight * 0.9) {
          sheetTranslateY.value = windowHeight
        }
        sheetTranslateY.value = withSpring(0, {
          damping: 28,
          stiffness: 250,
          mass: 0.9,
          overshootClamping: true
        })
      }
      return
    }

    if (!shouldRender) return

    if (reducedMotion) {
      sheetTranslateY.value = windowHeight
      setShouldRender(false)
    } else {
      sheetTranslateY.value = withTiming(
        windowHeight,
        { duration: 240 },
        (finished) => {
          if (finished) {
            scheduleOnRN(finishClose)
          }
        }
      )
    }
  }, [open, reducedMotion, shouldRender, sheetTranslateY, windowHeight, finishClose])

  // Hardware back button support on Android while Now Playing is open
  useEffect(() => {
    if (!open) return undefined
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setNowPlayingOpen(false)
      return true
    })
    return () => sub.remove()
  }, [open, setNowPlayingOpen])

  useEffect(() => {
    if (reducedMotion) {
      artworkScale.value = 1
      playBtnRadius.value = isPlaying ? 24 : 36
      return
    }
    artworkScale.value = withSpring(isPlaying ? 1 : 0.89, {
      damping: 18,
      stiffness: 180
    })
    playBtnRadius.value = withSpring(isPlaying ? 24 : 36, {
      damping: 20,
      stiffness: 260
    })
  }, [artworkScale, isPlaying, playBtnRadius, reducedMotion])

  const upcomingCount = useMemo(() => {
    if (!activeTrack || queueTracks.length === 0) return 0
    if (shuffle && shuffleOrderIds.length > 0) {
      const idx = shuffleOrderIds.indexOf(activeTrack.id)
      return idx >= 0 ? Math.max(0, shuffleOrderIds.length - idx - 1) : queueTracks.length
    }
    const idx = queueTracks.findIndex((t) => t.id === activeTrack.id)
    return idx >= 0 ? Math.max(0, queueTracks.length - idx - 1) : queueTracks.length
  }, [activeTrack, queueTracks, shuffle, shuffleOrderIds])

  const handleDismissFromGesture = useCallback(() => {
    triggerLightHaptic()
    setNowPlayingOpen(false)
  }, [setNowPlayingOpen])

  const handleSwipeNext = useCallback(() => {
    triggerLightHaptic()
    void skipNext('manual-next')
  }, [skipNext])

  const handleSwipePrev = useCallback(() => {
    triggerLightHaptic()
    void skipPrevious()
  }, [skipPrevious])

  // Header drag handle dismiss gesture (attached only to grabber + center title, not side buttons)
  const headerDismissGesture = usePanGesture({
    activeOffsetY: 12,
    failOffsetY: -10,
    failOffsetX: [-16, 16],
    onUpdate: (e) => {
      'worklet'
      sheetTranslateY.value = Math.max(0, e.translationY)
    },
    onDeactivate: (e) => {
      'worklet'
      if (!e.canceled && (e.translationY > 110 || e.velocityY > 650)) {
        scheduleOnRN(handleDismissFromGesture)
      } else {
        sheetTranslateY.value =
          reducedMotionSV.value === 1
            ? 0
            : withSpring(0, { damping: 28, stiffness: 250, overshootClamping: true })
      }
    }
  })

  // Vertical pull-down dismiss from the artwork stage area
  const stageDismissGesture = usePanGesture({
    activeOffsetY: 18,
    failOffsetY: -14,
    failOffsetX: [-18, 18],
    onUpdate: (e) => {
      'worklet'
      sheetTranslateY.value = Math.max(0, e.translationY)
    },
    onDeactivate: (e) => {
      'worklet'
      if (!e.canceled && (e.translationY > 110 || e.velocityY > 650)) {
        scheduleOnRN(handleDismissFromGesture)
      } else {
        sheetTranslateY.value =
          reducedMotionSV.value === 1
            ? 0
            : withSpring(0, { damping: 28, stiffness: 250, overshootClamping: true })
      }
    }
  })

  // Horizontal artwork swipe to skip next / previous track (low-bounce timing settle)
  const artworkSwipeGesture = usePanGesture({
    activeOffsetX: [-18, 18],
    failOffsetY: [-18, 18],
    onUpdate: (e) => {
      'worklet'
      artworkTranslateX.value = Math.max(-52, Math.min(52, e.translationX * 0.4))
    },
    onDeactivate: (e) => {
      'worklet'
      if (!e.canceled) {
        if (e.translationX < -64 || e.velocityX < -500) {
          scheduleOnRN(handleSwipeNext)
        } else if (e.translationX > 64 || e.velocityX > 500) {
          scheduleOnRN(handleSwipePrev)
        }
      }
      artworkTranslateX.value =
        reducedMotionSV.value === 1
          ? 0
          : withTiming(0, { duration: 190, easing: Easing.out(Easing.cubic) })
    }
  })

  const sheetAnimatedStyle = useAnimatedStyle(() => {
    const h = Math.max(1, windowHeightSV.value)
    const radius = interpolate(
      sheetTranslateY.value,
      [0, 120],
      [0, 28],
      Extrapolation.CLAMP
    )
    return {
      borderTopLeftRadius: radius,
      borderTopRightRadius: radius,
      opacity: interpolate(sheetTranslateY.value, [0, h], [1, 0.85], Extrapolation.CLAMP),
      transform: [{ translateY: sheetTranslateY.value }]
    }
  })

  const backdropAnimatedStyle = useAnimatedStyle(() => {
    const h = Math.max(1, windowHeightSV.value)
    return {
      opacity: interpolate(
        sheetTranslateY.value,
        [0, h * 0.85],
        [1, 0],
        Extrapolation.CLAMP
      )
    }
  })

  const artworkAnimatedStyle = useAnimatedStyle(() => {
    const dragScale = interpolate(
      Math.abs(artworkTranslateX.value),
      [0, 72],
      [1, 0.94],
      Extrapolation.CLAMP
    )
    return {
      transform: [
        { translateX: artworkTranslateX.value },
        { scale: artworkScale.value * dragScale }
      ]
    }
  })

  const playButtonAnimatedStyle = useAnimatedStyle(() => ({
    borderRadius: playBtnRadius.value
  }))

  if (!shouldRender || !activeTrack) return null

  const totalSec = duration > 0 ? duration : activeTrack.duration
  const artists = parseArtistList(activeTrack.artist)
  const artworkSize = Math.min(windowWidth - 52, Math.round(windowHeight * 0.36), 332)
  const subtitleSource = activeTrack.album?.trim() || activeTrack.artist

  const renderCompactTransport = () => (
    <View style={styles.compactTransport}>
      <ScalePressButton
        onPress={() => {
          triggerLightHaptic()
          void skipPrevious()
        }}
        accessibilityLabel="Previous track"
        style={styles.compactSideBtn}
      >
        <Ionicons name="play-skip-back" size={24} color={THEME.text} />
      </ScalePressButton>

      <ScalePressButton
        onPress={() => {
          triggerMediumHaptic()
          void togglePlayPause()
        }}
        pressedScale={0.9}
        accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
        style={[
          styles.compactPlayBtn,
          {
            backgroundColor: resolvedPalette.primary,
            shadowColor: resolvedPalette.primary
          }
        ]}
      >
        <Ionicons
          name={isPlaying ? 'pause' : 'play'}
          size={24}
          color={resolvedPalette.onPrimary}
          style={isPlaying ? undefined : { marginLeft: 3 }}
        />
      </ScalePressButton>

      <ScalePressButton
        onPress={() => {
          triggerLightHaptic()
          void skipNext('manual-next')
        }}
        accessibilityLabel="Next track"
        style={styles.compactSideBtn}
      >
        <Ionicons name="play-skip-forward" size={24} color={THEME.text} />
      </ScalePressButton>
    </View>
  )

  return (
    <View
      pointerEvents={open ? 'auto' : 'none'}
      style={[StyleSheet.absoluteFill, styles.overlayHost]}
    >
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.dimBackdrop, backdropAnimatedStyle]}
      />

      <Animated.View
        style={[
          styles.sheetRoot,
          { paddingTop: insets.top },
          sheetAnimatedStyle
        ]}
      >
        {/* Adaptive Glassmorphic Artwork Atmosphere */}
        {activeTrack.artworkUri ? (
          <Image
            source={{ uri: activeTrack.artworkUri }}
            blurRadius={58}
            resizeMode="cover"
            style={[StyleSheet.absoluteFill, styles.backdropBlurImage]}
          />
        ) : null}
        <LinearGradient
          colors={[resolvedPalette.ambientTop, 'rgba(9, 10, 15, 0.88)', '#06070B']}
          locations={[0, 0.54, 1]}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['transparent', resolvedPalette.ambientBottom]}
          start={{ x: 0.2, y: 0.35 }}
          end={{ x: 0.9, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />

        {/* Drag Handle + Minimal Header (pan detector excludes side buttons so taps work reliably) */}
        <View style={styles.headerWrap}>
          <GestureDetector gesture={headerDismissGesture}>
            <View style={styles.dragHandleHitZone}>
              <View style={styles.dragHandle} />
            </View>
          </GestureDetector>
          <View style={styles.header}>
            <ScalePressButton
              onPress={() => {
                triggerLightHaptic()
                setNowPlayingOpen(false)
              }}
              accessibilityLabel="Dismiss now playing"
              style={styles.headerIconBtn}
            >
              <Ionicons name="chevron-down" size={23} color={THEME.text} />
            </ScalePressButton>

            <GestureDetector gesture={headerDismissGesture}>
              <View style={styles.headerCenter}>
                <Text style={styles.headerOverline}>NOW PLAYING</Text>
                <Text numberOfLines={1} style={styles.headerSub}>
                  {subtitleSource}
                </Text>
              </View>
            </GestureDetector>

            <ScalePressButton
              onPress={() => {
                triggerLightHaptic()
                setActionTrack(activeTrack)
              }}
              accessibilityLabel="More track actions"
              style={styles.headerIconBtn}
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={THEME.text} />
            </ScalePressButton>
          </View>
        </View>

        {/* Body Content */}
        <View style={styles.body}>
          {viewMode === 'artwork' && (
            <View style={styles.playerBody}>
              {/* Frameless Artwork Hero (Swipe horizontally to skip, pull down to dismiss) */}
              <GestureDetector gesture={stageDismissGesture}>
                <View style={styles.artworkStage}>
                  <GestureDetector gesture={artworkSwipeGesture}>
                    <Animated.View
                      style={[
                        styles.artworkShadowWrap,
                        {
                          borderRadius: 22,
                          shadowColor: resolvedPalette.primary,
                          shadowOpacity: isPlaying ? 0.5 : 0.22
                        },
                        artworkAnimatedStyle
                      ]}
                    >
                      <ArtworkThumb
                        artworkUri={activeTrack.artworkUri}
                        seed={`${activeTrack.artist}:${activeTrack.title}`}
                        size={artworkSize}
                        radius={22}
                        iconSize={92}
                      />
                    </Animated.View>
                  </GestureDetector>
                </View>
              </GestureDetector>

              {/* Metadata, Scrubber, and Transport Cluster */}
              <View style={styles.heroControls}>
                <View style={styles.trackHeadingRow}>
                  <View style={styles.trackTextWrap}>
                    <Text numberOfLines={2} style={styles.trackTitle}>
                      {activeTrack.title}
                    </Text>
                    <View style={styles.artistPills}>
                      {artists.map((artistName, idx) => (
                        <Pressable
                          key={`${artistName}-${idx}`}
                          onPress={() => {
                            triggerLightHaptic()
                            setActiveTab('browse')
                            setBrowseSubTab('artists')
                            selectArtist(artistName)
                            setNowPlayingOpen(false)
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`View artist ${artistName}`}
                        >
                          <Text style={styles.artistText}>
                            {artistName}
                            {idx < artists.length - 1 ? ', ' : ''}
                          </Text>
                        </Pressable>
                      ))}
                    </View>
                  </View>

                  <ScalePressButton
                    onPress={() => {
                      triggerLightHaptic()
                      void toggleTrackLike(activeTrack.id)
                    }}
                    hitSlop={10}
                    pulseTrigger={activeTrack.isLiked}
                    accessibilityLabel={
                      activeTrack.isLiked ? 'Remove from liked songs' : 'Save to liked songs'
                    }
                    accessibilitySelected={activeTrack.isLiked}
                    style={[
                      styles.heartBtn,
                      activeTrack.isLiked && {
                        backgroundColor: THEME.roseSoft,
                        borderColor: THEME.roseBorder
                      }
                    ]}
                  >
                    <Ionicons
                      name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                      size={24}
                      color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
                    />
                  </ScalePressButton>
                </View>

                <InteractiveScrubber
                  currentTime={currentTime}
                  duration={totalSec}
                  palette={resolvedPalette}
                  isPlaying={isPlaying}
                  onSeek={(sec) => void seekTo(sec)}
                />

                <View style={styles.transport}>
                  <ScalePressButton
                    onPress={() => {
                      triggerLightHaptic()
                      toggleShuffle()
                    }}
                    accessibilityLabel={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
                    accessibilitySelected={shuffle}
                    style={[
                      styles.secondaryTransport,
                      shuffle && {
                        backgroundColor: resolvedPalette.softBg,
                        borderColor: resolvedPalette.border,
                        borderWidth: 1
                      }
                    ]}
                  >
                    <Ionicons
                      name="shuffle"
                      size={22}
                      color={shuffle ? resolvedPalette.glow : THEME.textMuted}
                    />
                  </ScalePressButton>

                  <ScalePressButton
                    onPress={() => {
                      triggerLightHaptic()
                      void skipPrevious()
                    }}
                    accessibilityLabel="Previous track"
                    style={styles.secondaryTransport}
                  >
                    <Ionicons name="play-skip-back" size={30} color={THEME.text} />
                  </ScalePressButton>

                  <ScalePressButton
                    onPress={() => {
                      triggerMediumHaptic()
                      void togglePlayPause()
                    }}
                    pressedScale={0.9}
                    accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
                  >
                    <Animated.View
                      style={[
                        styles.mainPlayBtn,
                        {
                          backgroundColor: resolvedPalette.primary,
                          shadowColor: resolvedPalette.primary
                        },
                        playButtonAnimatedStyle
                      ]}
                    >
                      <Ionicons
                        name={isPlaying ? 'pause' : 'play'}
                        size={34}
                        color={resolvedPalette.onPrimary}
                        style={isPlaying ? undefined : { marginLeft: 4 }}
                      />
                    </Animated.View>
                  </ScalePressButton>

                  <ScalePressButton
                    onPress={() => {
                      triggerLightHaptic()
                      void skipNext('manual-next')
                    }}
                    accessibilityLabel="Next track"
                    style={styles.secondaryTransport}
                  >
                    <Ionicons name="play-skip-forward" size={30} color={THEME.text} />
                  </ScalePressButton>

                  <ScalePressButton
                    onPress={() => {
                      triggerLightHaptic()
                      cycleRepeatMode()
                    }}
                    accessibilityLabel={`Repeat mode: ${repeatMode}`}
                    accessibilitySelected={repeatMode !== 'off'}
                    style={[
                      styles.secondaryTransport,
                      repeatMode !== 'off' && {
                        backgroundColor: resolvedPalette.softBg,
                        borderColor: resolvedPalette.border,
                        borderWidth: 1
                      }
                    ]}
                  >
                    <View style={styles.repeatWrap}>
                      <Ionicons
                        name="repeat"
                        size={22}
                        color={repeatMode !== 'off' ? resolvedPalette.glow : THEME.textMuted}
                      />
                      {repeatMode === 'one' && (
                        <Text style={[styles.repeatOneBadge, { color: resolvedPalette.glow }]}>
                          1
                        </Text>
                      )}
                    </View>
                  </ScalePressButton>
                </View>
              </View>
            </View>
          )}

          {viewMode === 'lyrics' && (
            <View style={styles.subViewBody}>
              <LyricsView
                track={activeTrack}
                currentTime={currentTime}
                lyricsState={lyricsState}
                palette={resolvedPalette}
                onSeek={(sec) => void seekTo(sec)}
                onAdjustOffset={(deltaMs) => void adjustLyricsOffset(deltaMs)}
                onRefresh={() => void loadLyricsForTrack(activeTrack, true)}
              />
              <View style={styles.compactControlsCard}>
                <InteractiveScrubber
                  compact
                  currentTime={currentTime}
                  duration={totalSec}
                  palette={resolvedPalette}
                  isPlaying={isPlaying}
                  onSeek={(sec) => void seekTo(sec)}
                />
                {renderCompactTransport()}
              </View>
            </View>
          )}

          {viewMode === 'queue' && (
            <View style={styles.subViewBody}>
              <QueueView
                activeTrack={activeTrack}
                queueTracks={queueTracks}
                shuffle={shuffle}
                shuffleOrderIds={shuffleOrderIds}
                historyStack={historyStack}
                isPlaying={isPlaying}
                palette={resolvedPalette}
                onPlayQueueIndex={(idx) => void playFromQueueIndex(idx)}
                onPlayHistoryTrack={(track) => void playTrack(track, undefined, false)}
                onRemoveQueueIndex={removeFromQueueAt}
                onMoveUpcoming={moveUpcomingTrack}
                onClearUpcoming={clearUpcomingQueue}
              />
              <View style={styles.compactControlsCard}>
                {renderCompactTransport()}
              </View>
            </View>
          )}
        </View>

        {/* Bottom Morphing Pill Action Dock */}
        <NowPlayingDock
          activeView={viewMode}
          onSelectView={(v) => setNowPlayingOpen(true, v)}
          upcomingCount={upcomingCount}
          palette={resolvedPalette}
          bottomInset={insets.bottom}
        />
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  overlayHost: {
    zIndex: 50,
    elevation: 24
  },
  dimBackdrop: {
    backgroundColor: 'rgba(4, 5, 9, 0.72)'
  },
  sheetRoot: {
    flex: 1,
    backgroundColor: '#06070B',
    overflow: 'hidden'
  },
  backdropBlurImage: {
    opacity: 0.34
  },
  headerWrap: {
    paddingHorizontal: 18,
    paddingTop: 2,
    paddingBottom: 4,
    alignItems: 'center'
  },
  dragHandleHitZone: {
    width: 120,
    paddingTop: 6,
    paddingBottom: 8,
    alignItems: 'center'
  },
  dragHandle: {
    width: 38,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.28)'
  },
  header: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)'
  },
  headerCenter: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center'
  },
  headerOverline: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 1.2
  },
  headerSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 1
  },
  body: {
    flex: 1,
    paddingHorizontal: 20
  },
  playerBody: {
    flex: 1,
    justifyContent: 'space-between',
    paddingBottom: 12
  },
  artworkStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10
  },
  artworkShadowWrap: {
    shadowOffset: { width: 0, height: 18 },
    shadowRadius: 30,
    elevation: 18
  },
  heroControls: {
    gap: 10
  },
  trackHeadingRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 14
  },
  trackTextWrap: {
    flex: 1,
    minWidth: 0
  },
  trackTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 23,
    fontWeight: '800',
    letterSpacing: -0.4
  },
  artistPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4
  },
  artistText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 15.5,
    fontWeight: '500'
  },
  heartBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: THEME.border
  },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
    paddingTop: 2
  },
  secondaryTransport: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mainPlayBtn: {
    width: 72,
    height: 72,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.42,
    shadowRadius: 16,
    elevation: 10
  },
  repeatWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center'
  },
  repeatOneBadge: {
    position: 'absolute',
    bottom: -6,
    right: -7,
    fontFamily: FONT_FAMILY,
    fontSize: 10,
    fontWeight: '800'
  },
  subViewBody: {
    flex: 1
  },
  compactControlsCard: {
    paddingTop: 4,
    paddingBottom: 8
  },
  compactTransport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 28,
    paddingTop: 2
  },
  compactSideBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  compactPlayBtn: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.36,
    shadowRadius: 10,
    elevation: 6
  }
})
