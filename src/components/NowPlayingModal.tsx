import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode
} from 'react'
import {
  ActivityIndicator,
  Animated,
  Image,
  Modal,
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type GestureResponderEvent,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { parseArtistList } from '../shared/artists'
import { formatDuration } from '../shared/format'
import { findActiveLyricIndex, parseLrc } from '../shared/lrcParser'
import type { MobileTrack } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

interface QueueDisplayEntry {
  track: MobileTrack
  queueIndex: number
  isCurrent: boolean
  isUpcoming: boolean
}

interface SpringPressButtonProps {
  onPress: () => void
  style?: StyleProp<ViewStyle>
  hitSlop?: number
  accessibilityLabel?: string
  pulseTrigger?: boolean
  children: ReactNode
}

function SpringPressButton({
  onPress,
  style,
  hitSlop = 10,
  accessibilityLabel,
  pulseTrigger,
  children
}: SpringPressButtonProps) {
  const scale = useRef(new Animated.Value(1)).current
  const prevPulse = useRef(pulseTrigger)

  useEffect(() => {
    if (pulseTrigger !== undefined && pulseTrigger !== prevPulse.current) {
      prevPulse.current = pulseTrigger
      if (pulseTrigger) {
        Animated.sequence([
          Animated.spring(scale, {
            toValue: 1.28,
            useNativeDriver: true,
            speed: 34,
            bounciness: 12
          }),
          Animated.spring(scale, {
            toValue: 1,
            useNativeDriver: true,
            speed: 22,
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
      speed: 44,
      bounciness: 6
    }).start()
  }

  const handlePressOut = () => {
    Animated.spring(scale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 26,
      bounciness: 12
    }).start()
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      hitSlop={hitSlop}
      accessibilityLabel={accessibilityLabel}
    >
      <Animated.View style={[style, { transform: [{ scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  )
}

export function NowPlayingModal() {
  const { height: windowHeight } = useWindowDimensions()

  const open = usePlayerStore((s) => s.nowPlayingOpen)
  const viewMode = usePlayerStore((s) => s.nowPlayingView)
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const queueTracks = usePlayerStore((s) => s.queueTracks)
  const shuffleOrderIds = usePlayerStore((s) => s.shuffleOrderIds)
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
  const seekTo = usePlayerStore((s) => s.seekTo)
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle)
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode)
  const playFromQueueIndex = usePlayerStore((s) => s.playFromQueueIndex)
  const removeFromQueueAt = usePlayerStore((s) => s.removeFromQueueAt)
  const clearUpcomingQueue = usePlayerStore((s) => s.clearUpcomingQueue)
  const loadLyricsForTrack = usePlayerStore((s) => s.loadLyricsForTrack)
  const adjustLyricsOffset = usePlayerStore((s) => s.adjustLyricsOffset)

  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)
  const openTrackDetails = useLibraryStore((s) => s.openTrackDetails)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)

  const [barWidth, setBarWidth] = useState(0)
  const [scrubSec, setScrubSec] = useState<number | null>(null)
  const [isScrubbing, setIsScrubbing] = useState(false)
  const [upNextY, setUpNextY] = useState(0)

  const playerScrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null)
  const seekBarRef = useRef<ComponentRef<typeof View> | null>(null)
  const barWindowXRef = useRef<number | null>(null)
  const barWidthRef = useRef(0)

  const modalTranslateY = useRef(new Animated.Value(0)).current
  const artworkScaleAnim = useRef(new Animated.Value(isPlaying ? 1 : 0.9)).current
  const playRadiusAnim = useRef(new Animated.Value(isPlaying ? 20 : 34)).current
  const playScaleAnim = useRef(new Animated.Value(1)).current
  const seekTrackHeightAnim = useRef(new Animated.Value(5)).current
  const seekThumbScaleAnim = useRef(new Animated.Value(1)).current

  const measureSeekBar = useCallback(() => {
    seekBarRef.current?.measureInWindow((x, _y, width) => {
      if (width > 0) {
        barWindowXRef.current = x
        barWidthRef.current = width
      }
    })
  }, [])

  useEffect(() => {
    if (open) {
      modalTranslateY.setValue(0)
      const timer = setTimeout(measureSeekBar, 140)
      return () => clearTimeout(timer)
    }
    return undefined
  }, [open, viewMode, measureSeekBar, modalTranslateY])

  useEffect(() => {
    Animated.spring(artworkScaleAnim, {
      toValue: isPlaying ? 1 : 0.9,
      useNativeDriver: true,
      speed: 14,
      bounciness: 6
    }).start()

    Animated.spring(playRadiusAnim, {
      toValue: isPlaying ? 20 : 34,
      useNativeDriver: false,
      speed: 18,
      bounciness: 8
    }).start()
  }, [isPlaying, artworkScaleAnim, playRadiusAnim])

  const dismissPanResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gs) =>
          gs.dy > 8 && Math.abs(gs.dy) > Math.abs(gs.dx) * 1.15,
        onPanResponderMove: (_evt, gs) => {
          modalTranslateY.setValue(Math.max(0, gs.dy))
        },
        onPanResponderRelease: (_evt, gs) => {
          if (gs.dy > 110 || gs.vy > 0.85) {
            Animated.timing(modalTranslateY, {
              toValue: windowHeight,
              duration: 180,
              useNativeDriver: true
            }).start(() => {
              setNowPlayingOpen(false)
            })
          } else {
            Animated.spring(modalTranslateY, {
              toValue: 0,
              useNativeDriver: true,
              speed: 22,
              bounciness: 7
            }).start()
          }
        },
        onPanResponderTerminate: () => {
          Animated.spring(modalTranslateY, {
            toValue: 0,
            useNativeDriver: true,
            speed: 22,
            bounciness: 7
          }).start()
        }
      }),
    [modalTranslateY, setNowPlayingOpen, windowHeight]
  )

  const parsedLines = useMemo(() => {
    if (!lyricsState.record?.syncedLyrics) return []
    return parseLrc(lyricsState.record.syncedLyrics)
  }, [lyricsState.record?.syncedLyrics])

  const effectiveTime = scrubSec ?? currentTime
  const activeLineIdx = useMemo(
    () => findActiveLyricIndex(parsedLines, effectiveTime, lyricsState.record?.offsetMs ?? 0),
    [parsedLines, effectiveTime, lyricsState.record?.offsetMs]
  )

  const queueEntries = useMemo<QueueDisplayEntry[]>(() => {
    if (!activeTrack) return []

    const indexed = queueTracks.map((track, queueIndex) => ({ track, queueIndex }))
    let ordered = indexed

    if (shuffle && shuffleOrderIds.length > 0) {
      const byId = new Map(indexed.map((entry) => [entry.track.id, entry]))
      const seen = new Set<number>()
      const shuffledEntries: typeof indexed = []

      for (const id of shuffleOrderIds) {
        if (seen.has(id)) continue
        const found = byId.get(id)
        if (found) {
          seen.add(id)
          shuffledEntries.push(found)
        }
      }

      for (const entry of indexed) {
        if (!seen.has(entry.track.id)) {
          shuffledEntries.push(entry)
        }
      }

      ordered = shuffledEntries
    }

    const currentPos = ordered.findIndex((entry) => entry.track.id === activeTrack.id)
    return ordered.map((entry, idx) => ({
      track: entry.track,
      queueIndex: entry.queueIndex,
      isCurrent: idx === currentPos,
      isUpcoming: currentPos === -1 || idx > currentPos
    }))
  }, [activeTrack, queueTracks, shuffle, shuffleOrderIds])

  const currentEntry = useMemo(
    () => queueEntries.find((entry) => entry.isCurrent) ?? null,
    [queueEntries]
  )

  const upcomingEntries = useMemo(
    () => queueEntries.filter((entry) => entry.isUpcoming),
    [queueEntries]
  )

  if (!activeTrack) return null

  const totalSec = duration > 0 ? duration : activeTrack.duration
  const progressRatio = totalSec > 0 ? Math.min(1, Math.max(0, effectiveTime / totalSec)) : 0
  const artists = parseArtistList(activeTrack.artist)
  const artworkSize = Math.min(276, Math.max(204, Math.round(windowHeight * 0.3)))
  const heroMinHeight = Math.max(540, windowHeight - 140)
  const nextUpcomingTrack = upcomingEntries[0]?.track ?? null

  const animateSeekBar = (active: boolean) => {
    Animated.spring(seekTrackHeightAnim, {
      toValue: active ? 9 : 5,
      useNativeDriver: false,
      speed: 28,
      bounciness: 6
    }).start()

    Animated.spring(seekThumbScaleAnim, {
      toValue: active ? 1.35 : 1,
      useNativeDriver: true,
      speed: 28,
      bounciness: 8
    }).start()
  }

  const computeSeekFromEvent = (event: GestureResponderEvent): number => {
    const width = barWidthRef.current
    if (width <= 0 || totalSec <= 0) return 0
    const { pageX, locationX } = event.nativeEvent
    const rawOffset =
      barWindowXRef.current !== null ? pageX - barWindowXRef.current : locationX
    const ratio = Math.min(1, Math.max(0, rawOffset / width))
    return ratio * totalSec
  }

  const handlePlayPressIn = () => {
    Animated.spring(playScaleAnim, {
      toValue: 0.88,
      useNativeDriver: true,
      speed: 42,
      bounciness: 6
    }).start()
  }

  const handlePlayPressOut = () => {
    Animated.spring(playScaleAnim, {
      toValue: 1,
      useNativeDriver: true,
      speed: 26,
      bounciness: 10
    }).start()
  }

  const renderSeekAndTransport = () => (
    <View style={styles.footer}>
      <View
        ref={seekBarRef}
        pointerEvents="box-only"
        onLayout={(e) => {
          const width = e.nativeEvent.layout.width
          if (width > 0) {
            barWidthRef.current = width
            setBarWidth(width)
          }
          measureSeekBar()
        }}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={(e) => {
          measureSeekBar()
          setIsScrubbing(true)
          setScrubSec(computeSeekFromEvent(e))
          animateSeekBar(true)
        }}
        onResponderMove={(e) => {
          setScrubSec(computeSeekFromEvent(e))
        }}
        onResponderRelease={(e) => {
          const target = computeSeekFromEvent(e)
          setScrubSec(null)
          setIsScrubbing(false)
          animateSeekBar(false)
          void seekTo(target)
        }}
        onResponderTerminate={() => {
          setScrubSec(null)
          setIsScrubbing(false)
          animateSeekBar(false)
        }}
        style={styles.seekTouchArea}
      >
        {isScrubbing && barWidth > 0 && (
          <View
            style={[
              styles.scrubPill,
              {
                left: Math.min(
                  Math.max(progressRatio * barWidth - 28, 0),
                  Math.max(0, barWidth - 56)
                ),
                backgroundColor: resolvedPalette.softBg,
                borderColor: resolvedPalette.border
              }
            ]}
          >
            <Text style={[styles.scrubPillText, { color: resolvedPalette.glow }]}>
              {formatDuration(effectiveTime)}
            </Text>
          </View>
        )}

        <Animated.View style={[styles.seekTrack, { height: seekTrackHeightAnim }]}>
          <View
            style={[
              styles.seekFill,
              { width: `${progressRatio * 100}%`, backgroundColor: resolvedPalette.glow }
            ]}
          />
          <Animated.View
            style={[
              styles.seekThumb,
              {
                left: `${progressRatio * 100}%`,
                backgroundColor: resolvedPalette.glow,
                shadowColor: resolvedPalette.glow,
                transform: [{ scale: seekThumbScaleAnim }]
              }
            ]}
          />
        </Animated.View>
      </View>

      <View style={styles.timeRow}>
        <Text
          style={[
            styles.timeText,
            isScrubbing && { color: resolvedPalette.glow, fontWeight: '700' }
          ]}
        >
          {formatDuration(effectiveTime)}
        </Text>
        <Text style={styles.timeText}>{formatDuration(totalSec)}</Text>
      </View>

      <View style={styles.transport}>
        <SpringPressButton
          onPress={toggleShuffle}
          accessibilityLabel={shuffle ? 'Disable shuffle' : 'Enable shuffle'}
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
            size={21}
            color={shuffle ? resolvedPalette.glow : THEME.textMuted}
          />
        </SpringPressButton>

        <SpringPressButton
          onPress={() => void skipPrevious()}
          accessibilityLabel="Previous track"
          style={styles.secondaryTransport}
        >
          <Ionicons name="play-skip-back" size={30} color={THEME.text} />
        </SpringPressButton>

        <Animated.View style={{ transform: [{ scale: playScaleAnim }] }}>
          <Pressable
            onPress={() => void togglePlayPause()}
            onPressIn={handlePlayPressIn}
            onPressOut={handlePlayPressOut}
            accessibilityLabel={isPlaying ? 'Pause' : 'Play'}
          >
            <Animated.View
              style={[
                styles.mainPlayBtn,
                {
                  backgroundColor: resolvedPalette.primary,
                  borderRadius: playRadiusAnim,
                  shadowColor: resolvedPalette.primary
                }
              ]}
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={34}
                color="#FFFFFF"
                style={isPlaying ? undefined : { marginLeft: 4 }}
              />
            </Animated.View>
          </Pressable>
        </Animated.View>

        <SpringPressButton
          onPress={() => void skipNext('manual-next')}
          accessibilityLabel="Next track"
          style={styles.secondaryTransport}
        >
          <Ionicons name="play-skip-forward" size={30} color={THEME.text} />
        </SpringPressButton>

        <SpringPressButton
          onPress={cycleRepeatMode}
          accessibilityLabel={`Repeat mode: ${repeatMode}`}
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
              size={21}
              color={repeatMode !== 'off' ? resolvedPalette.glow : THEME.textMuted}
            />
            {repeatMode === 'one' && (
              <Text style={[styles.repeatOneBadge, { color: resolvedPalette.glow }]}>1</Text>
            )}
          </View>
        </SpringPressButton>
      </View>
    </View>
  )

  const renderQueueItems = () => (
    <>
      <View style={styles.queueHeaderRow}>
        <View style={styles.queueTitleWrap}>
          <Text style={styles.queueSectionTitle}>Up Next</Text>
          <View
            style={[
              styles.queueCountPill,
              {
                backgroundColor: resolvedPalette.softBg,
                borderColor: resolvedPalette.border
              }
            ]}
          >
            <Text style={[styles.queueCountText, { color: resolvedPalette.glow }]}>
              {upcomingEntries.length}
            </Text>
          </View>
        </View>

        {upcomingEntries.length > 0 && (
          <Pressable
            onPress={clearUpcomingQueue}
            hitSlop={8}
            style={({ pressed }) => [styles.clearQueueBtn, pressed && styles.pressed]}
          >
            <Text style={styles.clearQueueText}>Clear</Text>
          </Pressable>
        )}
      </View>

      {/* Currently Playing */}
      <View
        style={[
          styles.queueCurrentCard,
          {
            backgroundColor: resolvedPalette.softBg,
            borderColor: resolvedPalette.border
          }
        ]}
      >
        <ArtworkThumb
          artworkUri={(currentEntry?.track ?? activeTrack).artworkUri}
          seed={`${(currentEntry?.track ?? activeTrack).artist}:${(currentEntry?.track ?? activeTrack).title}`}
          size={42}
          radius={10}
        />
        <View style={styles.queueItemText}>
          <Text numberOfLines={1} style={styles.queueItemTitle}>
            {(currentEntry?.track ?? activeTrack).title}
          </Text>
          <Text numberOfLines={1} style={styles.queueItemMeta}>
            {(currentEntry?.track ?? activeTrack).artist} ·{' '}
            {formatDuration((currentEntry?.track ?? activeTrack).duration)}
          </Text>
        </View>
        <View style={[styles.playingBadge, { borderColor: resolvedPalette.border }]}>
          <Ionicons
            name={isPlaying ? 'volume-high' : 'pause'}
            size={12}
            color={resolvedPalette.glow}
          />
          <Text style={[styles.playingBadgeText, { color: resolvedPalette.glow }]}>
            {isPlaying ? 'Playing' : 'Paused'}
          </Text>
        </View>
      </View>

      {upcomingEntries.length === 0 ? (
        <View style={styles.queueEmpty}>
          <Ionicons name="musical-notes-outline" size={24} color={THEME.textDim} />
          <Text style={styles.queueEmptyTitle}>No upcoming tracks</Text>
          <Text style={styles.queueEmptyHint}>
            Use &quot;Play Next&quot; or &quot;Add to Queue&quot; from any track menu.
          </Text>
        </View>
      ) : (
        <View style={styles.queueList}>
          {upcomingEntries.map((entry, idx) => (
            <Pressable
              key={`${entry.track.id}-${entry.queueIndex}-${idx}`}
              onPress={() => void playFromQueueIndex(entry.queueIndex)}
              style={({ pressed }) => [styles.queueRow, pressed && styles.pressed]}
            >
              <Text style={styles.queueIdx}>{idx + 1}</Text>
              <ArtworkThumb
                artworkUri={entry.track.artworkUri}
                seed={`${entry.track.artist}:${entry.track.title}`}
                size={40}
                radius={9}
              />
              <View style={styles.queueItemText}>
                <Text numberOfLines={1} style={styles.queueItemTitle}>
                  {entry.track.title}
                </Text>
                <Text numberOfLines={1} style={styles.queueItemMeta}>
                  {entry.track.artist} · {formatDuration(entry.track.duration)}
                </Text>
              </View>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation()
                  removeFromQueueAt(entry.queueIndex)
                }}
                hitSlop={10}
                accessibilityLabel={`Remove ${entry.track.title} from queue`}
                style={({ pressed }) => [styles.queueRemoveBtn, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={16} color={THEME.textDim} />
              </Pressable>
            </Pressable>
          ))}
        </View>
      )}
    </>
  )

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => setNowPlayingOpen(false)}
    >
      <View style={styles.modalBackdrop}>
        <Animated.View
          style={[styles.root, { transform: [{ translateY: modalTranslateY }] }]}
        >
          {/* Adaptive Glassmorphic Artwork Atmosphere */}
          {activeTrack.artworkUri ? (
            <Image
              source={{ uri: activeTrack.artworkUri }}
              blurRadius={55}
              resizeMode="cover"
              style={styles.backdropBlurImage}
            />
          ) : null}
          <LinearGradient
            colors={[resolvedPalette.ambientTop, 'rgba(9,10,15,0.9)', '#06070B']}
            locations={[0, 0.54, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />
          <LinearGradient
            colors={['transparent', resolvedPalette.ambientBottom]}
            start={{ x: 0.2, y: 0.35 }}
            end={{ x: 0.9, y: 1 }}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
            {/* Swipe-down Drag Pill & Top Header */}
            <View {...dismissPanResponder.panHandlers}>
              <View style={styles.dragPillWrap}>
                <View style={styles.dragPill} />
              </View>

              <View style={styles.header}>
                <SpringPressButton
                  onPress={() => setNowPlayingOpen(false)}
                  accessibilityLabel="Dismiss now playing"
                  style={styles.headerIconBtn}
                >
                  <Ionicons name="chevron-down" size={23} color={THEME.text} />
                </SpringPressButton>

                <View style={styles.segmented}>
                  {(
                    [
                      { id: 'artwork', label: 'Player' },
                      { id: 'queue', label: 'Queue' },
                      { id: 'lyrics', label: 'Lyrics' }
                    ] as const
                  ).map((seg) => {
                    const active = viewMode === seg.id
                    return (
                      <Pressable
                        key={seg.id}
                        onPress={() => setNowPlayingOpen(true, seg.id)}
                        style={[
                          styles.segmentBtn,
                          active && {
                            backgroundColor: resolvedPalette.softBg,
                            borderColor: resolvedPalette.border,
                            borderWidth: 1
                          }
                        ]}
                      >
                        <Text
                          style={[
                            styles.segmentLabel,
                            active && { color: resolvedPalette.glow }
                          ]}
                        >
                          {seg.label}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>

                <View style={styles.headerRightActions}>
                  <SpringPressButton
                    onPress={() => void openTrackDetails(activeTrack)}
                    accessibilityLabel="Song details"
                    style={styles.headerIconBtn}
                  >
                    <Ionicons
                      name="information-circle-outline"
                      size={21}
                      color={THEME.text}
                    />
                  </SpringPressButton>
                  <SpringPressButton
                    onPress={() => setActionTrack(activeTrack)}
                    accessibilityLabel="More track actions"
                    style={styles.headerIconBtn}
                  >
                    <Ionicons name="ellipsis-horizontal" size={20} color={THEME.text} />
                  </SpringPressButton>
                </View>
              </View>
            </View>

            {/* Body: Player (with scrollable Up Next), Queue, or Lyrics */}
            {viewMode === 'artwork' ? (
              <ScrollView
                ref={playerScrollRef}
                scrollEnabled={!isScrubbing}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.playerScrollContent}
              >
                <View style={[styles.playerHero, { minHeight: heroMinHeight }]}>
                  <View style={styles.artworkStage}>
                    <Animated.View
                      style={[
                        styles.artworkFrame,
                        {
                          borderColor: resolvedPalette.border,
                          shadowColor: resolvedPalette.primary,
                          shadowOpacity: isPlaying ? 0.48 : 0.2,
                          transform: [{ scale: artworkScaleAnim }]
                        }
                      ]}
                    >
                      <ArtworkThumb
                        artworkUri={activeTrack.artworkUri}
                        seed={`${activeTrack.artist}:${activeTrack.title}`}
                        size={artworkSize}
                        radius={24}
                        iconSize={84}
                      />
                    </Animated.View>
                  </View>

                  <View style={styles.heroBottom}>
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
                                setActiveTab('browse')
                                setBrowseSubTab('artists')
                                selectArtist(artistName)
                                setNowPlayingOpen(false)
                              }}
                            >
                              <Text style={styles.artistText}>
                                {artistName}
                                {idx < artists.length - 1 ? ', ' : ''}
                              </Text>
                            </Pressable>
                          ))}
                        </View>
                        <Text numberOfLines={1} style={styles.albumText}>
                          {activeTrack.album}
                        </Text>
                      </View>

                      <SpringPressButton
                        onPress={() => void toggleTrackLike(activeTrack.id)}
                        hitSlop={12}
                        pulseTrigger={activeTrack.isLiked}
                        accessibilityLabel={
                          activeTrack.isLiked ? 'Remove from liked songs' : 'Save to liked songs'
                        }
                        style={[
                          styles.heartBtn,
                          activeTrack.isLiked && {
                            backgroundColor: THEME.roseSoft,
                            borderColor: 'rgba(251, 113, 133, 0.36)'
                          }
                        ]}
                      >
                        <Ionicons
                          name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                          size={26}
                          color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
                        />
                      </SpringPressButton>
                    </View>

                    {renderSeekAndTransport()}

                    {/* Sleek Up Next Teaser Pill */}
                    <Pressable
                      onPress={() => {
                        if (upNextY > 0) {
                          playerScrollRef.current?.scrollTo({
                            y: Math.max(0, upNextY - 12),
                            animated: true
                          })
                        } else {
                          setNowPlayingOpen(true, 'queue')
                        }
                      }}
                      style={({ pressed }) => [
                        styles.upNextTeaser,
                        {
                          borderColor: resolvedPalette.border,
                          backgroundColor: 'rgba(255, 255, 255, 0.055)'
                        },
                        pressed && styles.pressed
                      ]}
                    >
                      <View
                        style={[
                          styles.upNextTeaserDot,
                          { backgroundColor: resolvedPalette.glow }
                        ]}
                      />
                      <Text numberOfLines={1} style={styles.upNextTeaserText}>
                        {nextUpcomingTrack
                          ? `Up Next: ${nextUpcomingTrack.title} · ${nextUpcomingTrack.artist}`
                          : 'Up Next · Scroll or tap for queue'}
                      </Text>
                      <View style={styles.upNextTeaserRight}>
                        <Text style={[styles.upNextTeaserBadge, { color: resolvedPalette.glow }]}>
                          Queue ({upcomingEntries.length})
                        </Text>
                        <Ionicons name="chevron-down" size={14} color={THEME.textMuted} />
                      </View>
                    </Pressable>
                  </View>
                </View>

                {/* Scrollable Up Next Queued Songs Glass Section */}
                <View
                  onLayout={(e) => setUpNextY(e.nativeEvent.layout.y)}
                  style={[styles.upNextGlassCard, { borderColor: THEME.borderStrong }]}
                >
                  {renderQueueItems()}
                </View>
              </ScrollView>
            ) : viewMode === 'queue' ? (
              <>
                <View style={[styles.queueTabPanel, { borderColor: THEME.borderStrong }]}>
                  <ScrollView
                    style={styles.queueTabScroll}
                    contentContainerStyle={styles.queueTabScrollContent}
                    showsVerticalScrollIndicator={false}
                  >
                    {renderQueueItems()}
                  </ScrollView>
                </View>
                {renderSeekAndTransport()}
              </>
            ) : (
              <>
                <View style={styles.lyricsBody}>
                  <View style={styles.lyricsToolbar}>
                    <Text numberOfLines={1} style={styles.lyricsSongTitle}>
                      {activeTrack.title}
                    </Text>
                    <View style={styles.lyricsControls}>
                      {parsedLines.length > 0 && (
                        <>
                          <Pressable
                            onPress={() => void adjustLyricsOffset(-250)}
                            style={styles.offsetChip}
                          >
                            <Text style={styles.offsetText}>-0.25s</Text>
                          </Pressable>
                          <Text style={styles.offsetReadout}>
                            {((lyricsState.record?.offsetMs ?? 0) / 1000).toFixed(2)}s
                          </Text>
                          <Pressable
                            onPress={() => void adjustLyricsOffset(250)}
                            style={styles.offsetChip}
                          >
                            <Text style={styles.offsetText}>+0.25s</Text>
                          </Pressable>
                        </>
                      )}
                      <Pressable
                        onPress={() => void loadLyricsForTrack(activeTrack, true)}
                        style={styles.offsetChip}
                      >
                        <Ionicons name="refresh" size={14} color={THEME.text} />
                      </Pressable>
                    </View>
                  </View>

                  {lyricsState.loading ? (
                    <View style={styles.lyricsCentered}>
                      <ActivityIndicator color={resolvedPalette.glow} size="large" />
                      <Text style={styles.lyricsHint}>Searching LRCLIB lyrics...</Text>
                    </View>
                  ) : lyricsState.record?.isInstrumental ? (
                    <View style={styles.lyricsCentered}>
                      <Ionicons
                        name="musical-notes"
                        size={38}
                        color={resolvedPalette.glow}
                      />
                      <Text style={styles.lyricsHint}>Instrumental Track</Text>
                    </View>
                  ) : parsedLines.length > 0 ? (
                    <ScrollView
                      style={styles.lyricsScroll}
                      contentContainerStyle={styles.lyricsScrollContent}
                    >
                      {parsedLines.map((line, idx) => {
                        const isCurrent = idx === activeLineIdx
                        return (
                          <Pressable
                            key={`${line.timeSec}-${idx}`}
                            onPress={() => void seekTo(line.timeSec)}
                            style={styles.lyricLineBtn}
                          >
                            <Text
                              style={[
                                styles.lyricLine,
                                isCurrent && [
                                  styles.lyricLineActive,
                                  { color: resolvedPalette.glow }
                                ]
                              ]}
                            >
                              {line.text}
                            </Text>
                          </Pressable>
                        )
                      })}
                    </ScrollView>
                  ) : lyricsState.record?.plainLyrics ? (
                    <ScrollView
                      style={styles.lyricsScroll}
                      contentContainerStyle={styles.lyricsScrollContent}
                    >
                      <Text style={styles.plainLyrics}>
                        {lyricsState.record.plainLyrics}
                      </Text>
                    </ScrollView>
                  ) : (
                    <View style={styles.lyricsCentered}>
                      <Ionicons name="mic-off-outline" size={36} color={THEME.textDim} />
                      <Text style={styles.lyricsHint}>
                        {lyricsState.error ?? 'No lyrics cached for this track yet.'}
                      </Text>
                      <Pressable
                        onPress={() => void loadLyricsForTrack(activeTrack, true)}
                        style={[
                          styles.retryBtn,
                          { backgroundColor: resolvedPalette.primary }
                        ]}
                      >
                        <Text style={styles.retryBtnText}>Retry LRCLIB Lookup</Text>
                      </Pressable>
                    </View>
                  )}
                </View>

                {renderSeekAndTransport()}
              </>
            )}
          </SafeAreaView>
        </Animated.View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  modalBackdrop: {
    flex: 1,
    backgroundColor: '#06070B'
  },
  root: {
    flex: 1,
    backgroundColor: '#06070B'
  },
  backdropBlurImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    opacity: 0.36
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 20
  },
  pressed: {
    opacity: 0.72
  },
  dragPillWrap: {
    alignItems: 'center',
    paddingTop: 6,
    paddingBottom: 2
  },
  dragPill: {
    width: 40,
    height: 4.5,
    borderRadius: 3,
    backgroundColor: 'rgba(255, 255, 255, 0.28)'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    gap: 8
  },
  headerRightActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  headerIconBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 18,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.12)'
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderRadius: 14,
    padding: 3,
    borderWidth: 1,
    borderColor: THEME.borderStrong
  },
  segmentBtn: {
    paddingHorizontal: 13,
    paddingVertical: 6,
    borderRadius: 11,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  segmentLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    color: THEME.textMuted
  },
  playerScrollContent: {
    paddingBottom: 28
  },
  playerHero: {
    justifyContent: 'space-between',
    paddingTop: 6,
    paddingBottom: 10
  },
  artworkStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12
  },
  artworkFrame: {
    padding: 4,
    borderRadius: 28,
    borderWidth: 1,
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
    shadowOffset: { width: 0, height: 14 },
    shadowRadius: 28,
    elevation: 16
  },
  heroBottom: {
    gap: 12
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
    color: THEME.text,
    fontSize: 22,
    fontWeight: '700'
  },
  artistPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginTop: 4
  },
  artistText: {
    color: THEME.textMuted,
    fontSize: 15,
    fontWeight: '500'
  },
  albumText: {
    color: THEME.textDim,
    fontSize: 12.5,
    marginTop: 4
  },
  heartBtn: {
    width: 46,
    height: 46,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 23,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    borderWidth: 1,
    borderColor: THEME.border
  },
  footer: {
    paddingBottom: 8
  },
  seekTouchArea: {
    paddingVertical: 14,
    position: 'relative',
    justifyContent: 'center'
  },
  scrubPill: {
    position: 'absolute',
    top: -16,
    minWidth: 56,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  scrubPillText: {
    fontSize: 11.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  seekTrack: {
    borderRadius: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    position: 'relative',
    justifyContent: 'center'
  },
  seekFill: {
    height: '100%',
    borderRadius: 5
  },
  seekThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7,
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.55,
    shadowRadius: 8,
    elevation: 4
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  timeText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontVariant: ['tabular-nums']
  },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 6
  },
  secondaryTransport: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mainPlayBtn: {
    width: 68,
    height: 68,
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
    fontSize: 10,
    fontWeight: '800'
  },
  upNextTeaser: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    marginTop: 4,
    gap: 8
  },
  upNextTeaserDot: {
    width: 7,
    height: 7,
    borderRadius: 4
  },
  upNextTeaserText: {
    flex: 1,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '500'
  },
  upNextTeaserRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4
  },
  upNextTeaserBadge: {
    fontSize: 12,
    fontWeight: '700'
  },
  upNextGlassCard: {
    marginTop: 14,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: 'rgba(17, 19, 28, 0.72)',
    padding: 14
  },
  queueTabPanel: {
    flex: 1,
    marginVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    backgroundColor: 'rgba(17, 19, 28, 0.72)',
    overflow: 'hidden'
  },
  queueTabScroll: {
    flex: 1
  },
  queueTabScrollContent: {
    padding: 14,
    paddingBottom: 24
  },
  queueHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12
  },
  queueTitleWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8
  },
  queueSectionTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '700'
  },
  queueCountPill: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 8,
    paddingVertical: 2
  },
  queueCountText: {
    fontSize: 11.5,
    fontWeight: '700'
  },
  clearQueueBtn: {
    borderRadius: 10,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  clearQueueText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  queueCurrentCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 14,
    borderWidth: 1,
    padding: 10,
    marginBottom: 10
  },
  playingBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 9,
    borderWidth: 1,
    backgroundColor: 'rgba(9, 10, 15, 0.45)',
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  playingBadgeText: {
    fontSize: 11,
    fontWeight: '700'
  },
  queueList: {
    gap: 4
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.025)'
  },
  queueIdx: {
    width: 18,
    color: THEME.textDim,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
    fontVariant: ['tabular-nums']
  },
  queueItemText: {
    flex: 1,
    minWidth: 0
  },
  queueItemTitle: {
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  queueItemMeta: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 1
  },
  queueRemoveBtn: {
    width: 30,
    height: 30,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 15
  },
  queueEmpty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 24,
    gap: 6
  },
  queueEmptyTitle: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  queueEmptyHint: {
    color: THEME.textMuted,
    fontSize: 12,
    textAlign: 'center'
  },
  lyricsBody: {
    flex: 1,
    marginVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.borderStrong,
    backgroundColor: 'rgba(17, 19, 28, 0.68)',
    overflow: 'hidden'
  },
  lyricsToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border,
    gap: 8
  },
  lyricsSongTitle: {
    flex: 1,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  lyricsControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  offsetChip: {
    borderRadius: 8,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    paddingHorizontal: 8,
    paddingVertical: 4
  },
  offsetText: {
    color: THEME.text,
    fontSize: 11.5,
    fontWeight: '600'
  },
  offsetReadout: {
    color: THEME.textMuted,
    fontSize: 11.5,
    minWidth: 40,
    textAlign: 'center'
  },
  lyricsCentered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12
  },
  lyricsHint: {
    color: THEME.textMuted,
    fontSize: 14,
    textAlign: 'center'
  },
  retryBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    marginTop: 4
  },
  retryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600'
  },
  lyricsScroll: {
    flex: 1
  },
  lyricsScrollContent: {
    padding: 18,
    paddingBottom: 40
  },
  lyricLineBtn: {
    paddingVertical: 7
  },
  lyricLine: {
    color: THEME.textMuted,
    fontSize: 17,
    lineHeight: 25,
    fontWeight: '500'
  },
  lyricLineActive: {
    fontSize: 20,
    lineHeight: 28,
    fontWeight: '700'
  },
  plainLyrics: {
    color: THEME.text,
    fontSize: 15,
    lineHeight: 24
  }
})
