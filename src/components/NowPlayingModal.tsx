import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useMemo, useState } from 'react'
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type GestureResponderEvent
} from 'react-native'
import { SafeAreaView } from 'react-native-safe-area-context'
import { parseArtistList } from '../shared/artists'
import { formatDuration } from '../shared/format'
import { findActiveLyricIndex, parseLrc } from '../shared/lrcParser'
import { ACCENT_PRESETS } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

export function NowPlayingModal() {
  const open = usePlayerStore((s) => s.nowPlayingOpen)
  const viewMode = usePlayerStore((s) => s.nowPlayingView)
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const shuffle = usePlayerStore((s) => s.shuffle)
  const repeatMode = usePlayerStore((s) => s.repeatMode)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const lyricsState = usePlayerStore((s) => s.lyricsState)

  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause)
  const skipNext = usePlayerStore((s) => s.skipNext)
  const skipPrevious = usePlayerStore((s) => s.skipPrevious)
  const seekTo = usePlayerStore((s) => s.seekTo)
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle)
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode)
  const loadLyricsForTrack = usePlayerStore((s) => s.loadLyricsForTrack)
  const adjustLyricsOffset = usePlayerStore((s) => s.adjustLyricsOffset)

  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)

  const [barWidth, setBarWidth] = useState(0)
  const [scrubSec, setScrubSec] = useState<number | null>(null)

  const parsedLines = useMemo(() => {
    if (!lyricsState.record?.syncedLyrics) return []
    return parseLrc(lyricsState.record.syncedLyrics)
  }, [lyricsState.record?.syncedLyrics])

  const effectiveTime = scrubSec ?? currentTime
  const activeLineIdx = useMemo(
    () => findActiveLyricIndex(parsedLines, effectiveTime, lyricsState.record?.offsetMs ?? 0),
    [parsedLines, effectiveTime, lyricsState.record?.offsetMs]
  )

  if (!activeTrack) return null

  const accent = ACCENT_PRESETS[accentPreset]
  const totalSec = duration > 0 ? duration : activeTrack.duration
  const progressRatio = totalSec > 0 ? Math.min(1, Math.max(0, effectiveTime / totalSec)) : 0
  const artists = parseArtistList(activeTrack.artist)

  const computeSeekFromTouch = (event: GestureResponderEvent): number => {
    if (barWidth <= 0 || totalSec <= 0) return 0
    const ratio = Math.min(1, Math.max(0, event.nativeEvent.locationX / barWidth))
    return ratio * totalSec
  }

  return (
    <Modal
      visible={open}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={() => setNowPlayingOpen(false)}
    >
      <LinearGradient
        colors={['#171B2D', THEME.bg, '#07080C']}
        style={styles.root}
      >
        <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
          {/* Top Header */}
          <View style={styles.header}>
            <Pressable
              onPress={() => setNowPlayingOpen(false)}
              hitSlop={10}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            >
              <Ionicons name="chevron-down" size={24} color={THEME.text} />
            </Pressable>

            <View style={styles.segmented}>
              <Pressable
                onPress={() => setNowPlayingOpen(true, 'artwork')}
                style={[
                  styles.segmentBtn,
                  viewMode === 'artwork' && { backgroundColor: accent.softBg }
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    viewMode === 'artwork' && { color: accent.glow }
                  ]}
                >
                  Player
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setNowPlayingOpen(true, 'lyrics')}
                style={[
                  styles.segmentBtn,
                  viewMode === 'lyrics' && { backgroundColor: accent.softBg }
                ]}
              >
                <Text
                  style={[
                    styles.segmentLabel,
                    viewMode === 'lyrics' && { color: accent.glow }
                  ]}
                >
                  Lyrics
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => setActionTrack(activeTrack)}
              hitSlop={10}
              style={({ pressed }) => [styles.headerIconBtn, pressed && styles.pressed]}
            >
              <Ionicons name="ellipsis-horizontal" size={22} color={THEME.text} />
            </Pressable>
          </View>

          {/* Body: Artwork or Lyrics */}
          {viewMode === 'artwork' ? (
            <View style={styles.artworkBody}>
              <View style={[styles.artworkFrame, { borderColor: accent.border }]}>
                <ArtworkThumb
                  artworkUri={activeTrack.artworkUri}
                  seed={`${activeTrack.artist}:${activeTrack.title}`}
                  size={270}
                  radius={24}
                  iconSize={84}
                />
              </View>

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

                <Pressable
                  onPress={() => void toggleTrackLike(activeTrack.id)}
                  hitSlop={12}
                  style={({ pressed }) => [styles.heartBtn, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                    size={28}
                    color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
                  />
                </Pressable>
              </View>
            </View>
          ) : (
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
                  <ActivityIndicator color={accent.glow} size="large" />
                  <Text style={styles.lyricsHint}>Searching LRCLIB lyrics...</Text>
                </View>
              ) : lyricsState.record?.isInstrumental ? (
                <View style={styles.lyricsCentered}>
                  <Ionicons name="musical-notes" size={38} color={accent.glow} />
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
                            isCurrent && [styles.lyricLineActive, { color: accent.glow }]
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
                  <Text style={styles.plainLyrics}>{lyricsState.record.plainLyrics}</Text>
                </ScrollView>
              ) : (
                <View style={styles.lyricsCentered}>
                  <Ionicons name="mic-off-outline" size={36} color={THEME.textDim} />
                  <Text style={styles.lyricsHint}>
                    {lyricsState.error ?? 'No lyrics cached for this track yet.'}
                  </Text>
                  <Pressable
                    onPress={() => void loadLyricsForTrack(activeTrack, true)}
                    style={[styles.retryBtn, { backgroundColor: accent.primary }]}
                  >
                    <Text style={styles.retryBtnText}>Retry LRCLIB Lookup</Text>
                  </Pressable>
                </View>
              )}
            </View>
          )}

          {/* Seek Bar & Transport */}
          <View style={styles.footer}>
            <View
              onLayout={(e) => setBarWidth(e.nativeEvent.layout.width)}
              onStartShouldSetResponder={() => true}
              onResponderGrant={(e) => setScrubSec(computeSeekFromTouch(e))}
              onResponderMove={(e) => setScrubSec(computeSeekFromTouch(e))}
              onResponderRelease={(e) => {
                const target = computeSeekFromTouch(e)
                setScrubSec(null)
                void seekTo(target)
              }}
              style={styles.seekTouchArea}
            >
              <View style={styles.seekTrack}>
                <View
                  style={[
                    styles.seekFill,
                    { width: `${progressRatio * 100}%`, backgroundColor: accent.glow }
                  ]}
                />
                <View
                  style={[
                    styles.seekThumb,
                    {
                      left: `${progressRatio * 100}%`,
                      backgroundColor: accent.glow
                    }
                  ]}
                />
              </View>
            </View>

            <View style={styles.timeRow}>
              <Text style={styles.timeText}>{formatDuration(effectiveTime)}</Text>
              <Text style={styles.timeText}>{formatDuration(totalSec)}</Text>
            </View>

            <View style={styles.transport}>
              <Pressable onPress={toggleShuffle} hitSlop={10} style={styles.secondaryTransport}>
                <Ionicons
                  name="shuffle"
                  size={22}
                  color={shuffle ? accent.glow : THEME.textMuted}
                />
              </Pressable>

              <Pressable
                onPress={() => void skipPrevious()}
                hitSlop={10}
                style={styles.secondaryTransport}
              >
                <Ionicons name="play-skip-back" size={30} color={THEME.text} />
              </Pressable>

              <Pressable
                onPress={() => void togglePlayPause()}
                style={({ pressed }) => [
                  styles.mainPlayBtn,
                  { backgroundColor: accent.primary },
                  pressed && styles.pressed
                ]}
              >
                <Ionicons
                  name={isPlaying ? 'pause' : 'play'}
                  size={34}
                  color="#FFFFFF"
                  style={isPlaying ? undefined : { marginLeft: 4 }}
                />
              </Pressable>

              <Pressable
                onPress={() => void skipNext('manual-next')}
                hitSlop={10}
                style={styles.secondaryTransport}
              >
                <Ionicons name="play-skip-forward" size={30} color={THEME.text} />
              </Pressable>

              <Pressable onPress={cycleRepeatMode} hitSlop={10} style={styles.secondaryTransport}>
                <View style={styles.repeatWrap}>
                  <Ionicons
                    name="repeat"
                    size={22}
                    color={repeatMode !== 'off' ? accent.glow : THEME.textMuted}
                  />
                  {repeatMode === 'one' && (
                    <Text style={[styles.repeatOneBadge, { color: accent.glow }]}>1</Text>
                  )}
                </View>
              </Pressable>
            </View>
          </View>
        </SafeAreaView>
      </LinearGradient>
    </Modal>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  safeArea: {
    flex: 1,
    paddingHorizontal: 20,
    justifyContent: 'space-between'
  },
  pressed: {
    opacity: 0.72
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 10
  },
  headerIconBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 20
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: 14,
    padding: 3,
    borderWidth: 1,
    borderColor: THEME.border
  },
  segmentBtn: {
    paddingHorizontal: 18,
    paddingVertical: 6,
    borderRadius: 11
  },
  segmentLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: THEME.textMuted
  },
  artworkBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 28
  },
  artworkFrame: {
    padding: 4,
    borderRadius: 28,
    borderWidth: 1,
    backgroundColor: 'rgba(255,255,255,0.03)'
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
    backgroundColor: 'rgba(255,255,255,0.05)'
  },
  lyricsBody: {
    flex: 1,
    marginVertical: 8,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255,255,255,0.03)',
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
    backgroundColor: 'rgba(255,255,255,0.06)',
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
  },
  footer: {
    paddingBottom: 14
  },
  seekTouchArea: {
    paddingVertical: 12
  },
  seekTrack: {
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.14)',
    position: 'relative',
    justifyContent: 'center'
  },
  seekFill: {
    height: '100%',
    borderRadius: 3
  },
  seekThumb: {
    position: 'absolute',
    width: 14,
    height: 14,
    borderRadius: 7,
    marginLeft: -7
  },
  timeRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 14
  },
  timeText: {
    color: THEME.textMuted,
    fontSize: 12
  },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8
  },
  secondaryTransport: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center'
  },
  mainPlayBtn: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center'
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
  }
})
