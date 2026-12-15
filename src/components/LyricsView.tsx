import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useEffect, useMemo, useRef, useState, type ComponentRef } from 'react'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent
} from 'react-native'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { findActiveLyricIndex, parseLrc } from '../shared/lrcParser'
import type { MobileTrack, ResolvedThemePalette } from '../shared/types'
import type { LyricsViewState } from '../store/usePlayerStore'
import { RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

interface LyricsViewProps {
  track: MobileTrack
  currentTime: number
  lyricsState: LyricsViewState
  palette: ResolvedThemePalette
  onSeek: (seconds: number) => void
  onAdjustOffset: (deltaMs: number) => void
  onRefresh: () => void
}

interface LineLayout {
  y: number
  height: number
}

/**
 * Full-bleed atmospheric synchronized lyrics surface with smart auto-scroll
 * that yields cleanly to manual scrolling and lets listeners tap any line to seek.
 */
export function LyricsView({
  track,
  currentTime,
  lyricsState,
  palette,
  onSeek,
  onAdjustOffset,
  onRefresh
}: LyricsViewProps) {
  const reducedMotion = useReducedMotion()
  const scrollRef = useRef<ComponentRef<typeof ScrollView> | null>(null)
  const lineLayoutsRef = useRef<Record<number, LineLayout>>({})
  const idleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [viewportHeight, setViewportHeight] = useState(0)
  const [userScrolling, setUserScrolling] = useState(false)
  const [syncOpen, setSyncOpen] = useState(false)

  const parsedLines = useMemo(() => {
    if (!lyricsState.record?.syncedLyrics) return []
    return parseLrc(lyricsState.record.syncedLyrics)
  }, [lyricsState.record?.syncedLyrics])

  const offsetMs = lyricsState.record?.offsetMs ?? 0
  const activeLineIdx = useMemo(
    () => findActiveLyricIndex(parsedLines, currentTime, offsetMs),
    [parsedLines, currentTime, offsetMs]
  )

  const clearIdleTimer = useCallback(() => {
    if (idleTimerRef.current) {
      clearTimeout(idleTimerRef.current)
      idleTimerRef.current = null
    }
  }, [])

  useEffect(() => {
    lineLayoutsRef.current = {}
    setUserScrolling(false)
    clearIdleTimer()
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [track.id, clearIdleTimer])

  useEffect(() => () => clearIdleTimer(), [clearIdleTimer])

  const scrollToLine = useCallback(
    (index: number, animated: boolean) => {
      if (index < 0 || viewportHeight <= 0) return
      const layout = lineLayoutsRef.current[index]
      if (!layout) return
      const targetY = Math.max(0, layout.y - viewportHeight * 0.34)
      scrollRef.current?.scrollTo({ y: targetY, animated })
    },
    [viewportHeight]
  )

  useEffect(() => {
    if (!userScrolling && activeLineIdx >= 0) {
      scrollToLine(activeLineIdx, !reducedMotion)
    }
  }, [activeLineIdx, userScrolling, reducedMotion, scrollToLine])

  const handleScrollBeginDrag = () => {
    setUserScrolling(true)
    clearIdleTimer()
    idleTimerRef.current = setTimeout(() => {
      setUserScrolling(false)
    }, 4000)
  }

  const handleResyncScroll = () => {
    triggerSelectionHaptic()
    clearIdleTimer()
    setUserScrolling(false)
    if (activeLineIdx >= 0) {
      scrollToLine(activeLineIdx, !reducedMotion)
    }
  }

  const handleViewportLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height
    if (h > 0) setViewportHeight(h)
  }

  const offsetSecLabel = `${offsetMs >= 0 ? '+' : ''}${(offsetMs / 1000).toFixed(2)}s`

  return (
    <View style={styles.root}>
      {/* Compact Track Header Strip */}
      <View style={styles.topStrip}>
        <ArtworkThumb
          artworkUri={track.artworkUri}
          seed={`${track.artist}:${track.title}`}
          size={38}
          radius={9}
        />
        <View style={styles.trackMeta}>
          <Text numberOfLines={1} style={styles.trackTitle}>
            {track.title}
          </Text>
          <Text numberOfLines={1} style={styles.trackArtist}>
            {track.artist}
          </Text>
        </View>

        <Pressable
          onPress={() => {
            triggerSelectionHaptic()
            setSyncOpen((v) => !v)
          }}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Toggle lyric sync and refresh controls"
          accessibilityState={{ expanded: syncOpen }}
          style={({ pressed }) => [
            styles.syncPill,
            (syncOpen || offsetMs !== 0) && {
              backgroundColor: palette.softBg,
              borderColor: palette.border
            },
            pressed && styles.pressed
          ]}
        >
          <Ionicons
            name="timer-outline"
            size={14}
            color={syncOpen || offsetMs !== 0 ? palette.glow : THEME.textMuted}
          />
          <Text
            style={[
              styles.syncPillText,
              (syncOpen || offsetMs !== 0) && { color: palette.glow }
            ]}
          >
            {offsetMs !== 0 ? offsetSecLabel : 'Sync'}
          </Text>
        </Pressable>
      </View>

      {syncOpen && (
        <View style={styles.syncToolbar}>
          {parsedLines.length > 0 && (
            <View style={styles.offsetGroup}>
              <Pressable
                onPress={() => {
                  triggerSelectionHaptic()
                  onAdjustOffset(-250)
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Delay lyrics by 0.25 seconds"
                style={({ pressed }) => [styles.offsetBtn, pressed && styles.pressed]}
              >
                <Text style={styles.offsetBtnText}>-0.25s</Text>
              </Pressable>
              <Text style={styles.offsetReadout}>{offsetSecLabel}</Text>
              <Pressable
                onPress={() => {
                  triggerSelectionHaptic()
                  onAdjustOffset(250)
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Advance lyrics by 0.25 seconds"
                style={({ pressed }) => [styles.offsetBtn, pressed && styles.pressed]}
              >
                <Text style={styles.offsetBtnText}>+0.25s</Text>
              </Pressable>
            </View>
          )}
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              onRefresh()
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Refresh lyrics from LRCLIB"
            style={({ pressed }) => [styles.refreshBtn, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={14} color={THEME.text} />
            <Text style={styles.refreshBtnText}>Refresh</Text>
          </Pressable>
        </View>
      )}

      {/* Full-Bleed Lyrics Body */}
      <View style={styles.body} onLayout={handleViewportLayout}>
        {lyricsState.loading ? (
          <View style={styles.centered}>
            <ActivityIndicator color={palette.glow} size="large" />
            <Text style={styles.hint}>Searching LRCLIB lyrics...</Text>
          </View>
        ) : lyricsState.record?.isInstrumental ? (
          <View style={styles.centered}>
            <Ionicons name="musical-notes" size={40} color={palette.glow} />
            <Text style={styles.hint}>Instrumental Track</Text>
          </View>
        ) : parsedLines.length > 0 ? (
          <>
            <ScrollView
              ref={scrollRef}
              showsVerticalScrollIndicator={false}
              onScrollBeginDrag={handleScrollBeginDrag}
              contentContainerStyle={styles.scrollContent}
            >
              {parsedLines.map((line, idx) => {
                const isCurrent = idx === activeLineIdx
                const isPast = activeLineIdx >= 0 && idx < activeLineIdx
                return (
                  <Pressable
                    key={`${line.timeSec}-${idx}`}
                    onLayout={(e) => {
                      lineLayoutsRef.current[idx] = {
                        y: e.nativeEvent.layout.y,
                        height: e.nativeEvent.layout.height
                      }
                    }}
                    onPress={() => {
                      triggerLightHaptic()
                      setUserScrolling(false)
                      clearIdleTimer()
                      onSeek(line.timeSec)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Jump to lyric: ${line.text}`}
                    style={({ pressed }) => [styles.lineBtn, pressed && styles.pressed]}
                  >
                    <Text
                      style={[
                        styles.lineText,
                        isPast && styles.linePast,
                        !isPast && !isCurrent && styles.lineUpcoming,
                        isCurrent && [
                          styles.lineActive,
                          { textShadowColor: palette.primary }
                        ]
                      ]}
                    >
                      {line.text}
                    </Text>
                  </Pressable>
                )
              })}
            </ScrollView>

            {/* Atmospheric edge fades */}
            <LinearGradient
              colors={['rgba(9, 10, 15, 0.72)', 'rgba(9, 10, 15, 0)']}
              pointerEvents="none"
              style={styles.topFade}
            />
            <LinearGradient
              colors={['rgba(9, 10, 15, 0)', 'rgba(9, 10, 15, 0.78)']}
              pointerEvents="none"
              style={styles.bottomFade}
            />

            {userScrolling && activeLineIdx >= 0 && (
              <Pressable
                onPress={handleResyncScroll}
                accessibilityRole="button"
                accessibilityLabel="Sync lyrics back to current playback position"
                style={({ pressed }) => [
                  styles.resyncPill,
                  {
                    backgroundColor: THEME.dockBg,
                    borderColor: palette.border
                  },
                  pressed && styles.pressed
                ]}
              >
                <Ionicons name="locate-outline" size={14} color={palette.glow} />
                <Text style={[styles.resyncText, { color: palette.glow }]}>
                  Sync to song
                </Text>
              </Pressable>
            )}
          </>
        ) : lyricsState.record?.plainLyrics ? (
          <>
            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.scrollContent}
            >
              <Text style={styles.plainLyrics}>{lyricsState.record.plainLyrics}</Text>
            </ScrollView>
            <LinearGradient
              colors={['rgba(9, 10, 15, 0.72)', 'rgba(9, 10, 15, 0)']}
              pointerEvents="none"
              style={styles.topFade}
            />
            <LinearGradient
              colors={['rgba(9, 10, 15, 0)', 'rgba(9, 10, 15, 0.78)']}
              pointerEvents="none"
              style={styles.bottomFade}
            />
          </>
        ) : (
          <View style={styles.centered}>
            <Ionicons name="mic-off-outline" size={38} color={THEME.textDim} />
            <Text style={styles.hint}>
              {lyricsState.error ?? 'No lyrics cached for this track yet.'}
            </Text>
            <Pressable
              onPress={() => {
                triggerLightHaptic()
                onRefresh()
              }}
              accessibilityRole="button"
              accessibilityLabel="Retry LRCLIB lookup"
              style={({ pressed }) => [
                styles.retryBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.retryBtnText, { color: palette.onPrimary }]}>
                Retry LRCLIB Lookup
              </Text>
            </Pressable>
          </View>
        )}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  pressed: {
    opacity: 0.72
  },
  topStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 2,
    paddingVertical: 6
  },
  trackMeta: {
    flex: 1,
    minWidth: 0
  },
  trackTitle: {
    color: THEME.text,
    fontSize: 14.5,
    fontWeight: '700'
  },
  trackArtist: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 1
  },
  syncPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 34,
    paddingHorizontal: 11,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    backgroundColor: 'rgba(255, 255, 255, 0.06)'
  },
  syncPillText: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  syncToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
    marginBottom: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(15, 18, 28, 0.72)'
  },
  offsetGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  offsetBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  offsetBtnText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums']
  },
  offsetReadout: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
    minWidth: 48,
    textAlign: 'center',
    fontVariant: ['tabular-nums']
  },
  refreshBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  refreshBtnText: {
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600'
  },
  body: {
    flex: 1,
    position: 'relative',
    marginTop: 4
  },
  scrollContent: {
    paddingTop: 28,
    paddingBottom: 68,
    paddingHorizontal: 4
  },
  lineBtn: {
    paddingVertical: 9
  },
  lineText: {
    fontSize: 20,
    lineHeight: 29,
    fontWeight: '700'
  },
  linePast: {
    color: 'rgba(248, 250, 252, 0.34)'
  },
  lineUpcoming: {
    color: 'rgba(248, 250, 252, 0.56)'
  },
  lineActive: {
    fontSize: 23,
    lineHeight: 32,
    fontWeight: '800',
    color: '#FFFFFF',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12
  },
  plainLyrics: {
    color: 'rgba(248, 250, 252, 0.88)',
    fontSize: 18,
    lineHeight: 28,
    fontWeight: '500'
  },
  topFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 26
  },
  bottomFade: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 44
  },
  resyncPill: {
    position: 'absolute',
    right: 4,
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.pill,
    borderWidth: 1
  },
  resyncText: {
    fontSize: 12,
    fontWeight: '700'
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12
  },
  hint: {
    color: THEME.textMuted,
    fontSize: 14.5,
    textAlign: 'center'
  },
  retryBtn: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 18,
    paddingVertical: 11,
    marginTop: 4
  },
  retryBtnText: {
    fontSize: 13.5,
    fontWeight: '700'
  }
})
