import Ionicons from '@expo/vector-icons/Ionicons'
import { memo, useMemo, useState } from 'react'
import { FlatList, Platform, Pressable, StyleSheet, Text, View } from 'react-native'
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler'
import Animated, {
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming
} from 'react-native-reanimated'
import { scheduleOnRN } from 'react-native-worklets'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { formatDuration } from '../shared/format'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import type { MobileTrack, ResolvedThemePalette } from '../shared/types'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'
import { EqualizerBars } from './EqualizerBars'

interface QueueDisplayEntry {
  track: MobileTrack
  queueIndex: number
  isCurrent: boolean
  isUpcoming: boolean
}

interface QueueViewProps {
  activeTrack: MobileTrack
  queueTracks: MobileTrack[]
  shuffle: boolean
  shuffleOrderIds: number[]
  historyStack: MobileTrack[]
  isPlaying: boolean
  palette: ResolvedThemePalette
  onPlayQueueIndex: (index: number) => void
  onPlayHistoryTrack: (track: MobileTrack) => void
  onRemoveQueueIndex: (index: number) => void
  onMoveUpcoming: (trackId: number, direction: 'up' | 'down') => void
  onClearUpcoming: () => void
}

interface SwipeableQueueRowProps {
  entry: QueueDisplayEntry
  index: number
  isFirst: boolean
  isLast: boolean
  reducedMotion: boolean
  onPlay: () => void
  onRemove: () => void
  onMoveUp: () => void
  onMoveDown: () => void
}

const SWIPE_REMOVE_THRESHOLD = -84

const SwipeableQueueRow = memo(function SwipeableQueueRow({
  entry,
  index,
  isFirst,
  isLast,
  reducedMotion,
  onPlay,
  onRemove,
  onMoveUp,
  onMoveDown
}: SwipeableQueueRowProps) {
  const translateX = useSharedValue(0)
  const reducedMotionSV = useSharedValue(reducedMotion ? 1 : 0)
  reducedMotionSV.value = reducedMotion ? 1 : 0

  const handleSwipeRemove = () => {
    triggerLightHaptic()
    onRemove()
  }

  const panGesture = usePanGesture({
    activeOffsetX: [-16, 16],
    failOffsetY: [-10, 10],
    onUpdate: (e) => {
      'worklet'
      // Only allow swipe left to reveal remove action
      const next = Math.min(0, Math.max(-132, e.translationX))
      translateX.value = next
    },
    onDeactivate: (e) => {
      'worklet'
      if (!e.canceled && e.translationX <= SWIPE_REMOVE_THRESHOLD) {
        if (reducedMotionSV.value === 1) {
          translateX.value = -240
        } else {
          translateX.value = withTiming(-240, { duration: 150 })
        }
        scheduleOnRN(handleSwipeRemove)
      } else {
        translateX.value =
          reducedMotionSV.value === 1
            ? 0
            : withSpring(0, { damping: 20, stiffness: 300 })
      }
    }
  })

  const rowAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: translateX.value }]
  }))

  const trashBackdropStyle = useAnimatedStyle(() => ({
    opacity: interpolate(-translateX.value, [0, 36, 84], [0, 0.55, 1])
  }))

  return (
    <View style={styles.swipeWrap}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, styles.swipeBackdrop, trashBackdropStyle]}
      >
        <Ionicons name="trash-outline" size={18} color={THEME.danger} />
      </Animated.View>

      <GestureDetector gesture={panGesture}>
        <Animated.View style={rowAnimatedStyle}>
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              onPlay()
            }}
            accessibilityRole="button"
            accessibilityLabel={`Play ${entry.track.title} by ${entry.track.artist}`}
            style={({ pressed }) => [styles.queueRow, pressed && styles.pressed]}
          >
            <Text style={styles.queueIdx}>{index + 1}</Text>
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

            <View style={styles.rowActions}>
              <Pressable
                onPress={(e) => {
                  e.stopPropagation()
                  if (!isFirst) {
                    triggerSelectionHaptic()
                    onMoveUp()
                  }
                }}
                disabled={isFirst}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`Move ${entry.track.title} up in queue`}
                style={({ pressed }) => [
                  styles.smallActionBtn,
                  isFirst && styles.actionDisabled,
                  pressed && !isFirst && styles.pressed
                ]}
              >
                <Ionicons name="chevron-up" size={16} color={THEME.textMuted} />
              </Pressable>

              <Pressable
                onPress={(e) => {
                  e.stopPropagation()
                  if (!isLast) {
                    triggerSelectionHaptic()
                    onMoveDown()
                  }
                }}
                disabled={isLast}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`Move ${entry.track.title} down in queue`}
                style={({ pressed }) => [
                  styles.smallActionBtn,
                  isLast && styles.actionDisabled,
                  pressed && !isLast && styles.pressed
                ]}
              >
                <Ionicons name="chevron-down" size={16} color={THEME.textMuted} />
              </Pressable>

              <Pressable
                onPress={(e) => {
                  e.stopPropagation()
                  triggerLightHaptic()
                  onRemove()
                }}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel={`Remove ${entry.track.title} from queue`}
                style={({ pressed }) => [styles.smallActionBtn, pressed && styles.pressed]}
              >
                <Ionicons name="close" size={16} color={THEME.textDim} />
              </Pressable>
            </View>
          </Pressable>
        </Animated.View>
      </GestureDetector>
    </View>
  )
})

/**
 * Dedicated Queue & History manager with Now Playing anchor, live EQ,
 * swipe-to-remove gestures, and upcoming track reordering.
 */
export function QueueView({
  activeTrack,
  queueTracks,
  shuffle,
  shuffleOrderIds,
  historyStack,
  isPlaying,
  palette,
  onPlayQueueIndex,
  onPlayHistoryTrack,
  onRemoveQueueIndex,
  onMoveUpcoming,
  onClearUpcoming
}: QueueViewProps) {
  const reducedMotion = useReducedMotion()
  const [tab, setTab] = useState<'upcoming' | 'history'>('upcoming')

  const { currentEntry, upcomingEntries } = useMemo(() => {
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
    const entries: QueueDisplayEntry[] = ordered.map((entry, idx) => ({
      track: entry.track,
      queueIndex: entry.queueIndex,
      isCurrent: idx === currentPos,
      isUpcoming: currentPos === -1 || idx > currentPos
    }))

    return {
      currentEntry: entries.find((e) => e.isCurrent) ?? null,
      upcomingEntries: entries.filter((e) => e.isUpcoming)
    }
  }, [activeTrack.id, queueTracks, shuffle, shuffleOrderIds])

  const anchorTrack = currentEntry?.track ?? activeTrack
  const visibleHistory = useMemo(() => historyStack.slice(0, 20), [historyStack])

  return (
    <View style={styles.root}>
      {/* Currently Playing Anchor */}
      <View
        style={[
          styles.anchorCard,
          {
            backgroundColor: palette.softBg,
            borderColor: palette.border,
            borderTopColor: THEME.glassHighlight
          }
        ]}
      >
        <ArtworkThumb
          artworkUri={anchorTrack.artworkUri}
          seed={`${anchorTrack.artist}:${anchorTrack.title}`}
          size={44}
          radius={10}
        />
        <View style={styles.queueItemText}>
          <Text numberOfLines={1} style={[styles.anchorTitle, { color: palette.glow }]}>
            {anchorTrack.title}
          </Text>
          <Text numberOfLines={1} style={styles.queueItemMeta}>
            {anchorTrack.artist} · {formatDuration(anchorTrack.duration)}
          </Text>
        </View>
        <View style={styles.anchorEqWrap}>
          <EqualizerBars isPlaying={isPlaying} color={palette.glow} height={14} />
        </View>
      </View>

      {/* Sub-header: Up Next / History + Clear */}
      <View style={styles.subHeader}>
        <View style={styles.modeSwitchRow}>
          <Pressable
            onPress={() => {
              triggerSelectionHaptic()
              setTab('upcoming')
            }}
            hitSlop={4}
            accessibilityRole="tab"
            accessibilityLabel={`Up Next, ${upcomingEntries.length} tracks`}
            accessibilityState={{ selected: tab === 'upcoming' }}
            style={[
              styles.subChip,
              tab === 'upcoming' && {
                backgroundColor: palette.softBg,
                borderColor: palette.border
              }
            ]}
          >
            <Text
              style={[
                styles.subChipText,
                tab === 'upcoming' && { color: palette.glow }
              ]}
            >
              Up Next ({upcomingEntries.length})
            </Text>
          </Pressable>

          {visibleHistory.length > 0 && (
            <Pressable
              onPress={() => {
                triggerSelectionHaptic()
                setTab('history')
              }}
              hitSlop={4}
              accessibilityRole="tab"
              accessibilityLabel={`History, ${visibleHistory.length} tracks`}
              accessibilityState={{ selected: tab === 'history' }}
              style={[
                styles.subChip,
                tab === 'history' && {
                  backgroundColor: palette.softBg,
                  borderColor: palette.border
                }
              ]}
            >
              <Text
                style={[
                  styles.subChipText,
                  tab === 'history' && { color: palette.glow }
                ]}
              >
                History ({visibleHistory.length})
              </Text>
            </Pressable>
          )}
        </View>

        {tab === 'upcoming' && upcomingEntries.length > 0 && (
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              onClearUpcoming()
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Clear upcoming queue"
            style={({ pressed }) => [styles.clearBtn, pressed && styles.pressed]}
          >
            <Text style={styles.clearBtnText}>Clear</Text>
          </Pressable>
        )}
      </View>

      {tab === 'upcoming' ? (
        <FlatList
          data={upcomingEntries}
          keyExtractor={(item, idx) => `${item.track.id}-${item.queueIndex}-${idx}`}
          renderItem={({ item, index }) => (
            <SwipeableQueueRow
              entry={item}
              index={index}
              isFirst={index === 0}
              isLast={index === upcomingEntries.length - 1}
              reducedMotion={reducedMotion}
              onPlay={() => onPlayQueueIndex(item.queueIndex)}
              onRemove={() => onRemoveQueueIndex(item.queueIndex)}
              onMoveUp={() => onMoveUpcoming(item.track.id, 'up')}
              onMoveDown={() => onMoveUpcoming(item.track.id, 'down')}
            />
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Ionicons name="musical-notes-outline" size={28} color={THEME.textDim} />
              <Text style={styles.emptyTitle}>No upcoming tracks</Text>
              <Text style={styles.emptyHint}>
                Use &quot;Play Next&quot; or &quot;Add to Queue&quot; from any track menu.
              </Text>
            </View>
          }
        />
      ) : (
        <FlatList
          data={visibleHistory}
          keyExtractor={(item, idx) => `hist-${item.id}-${idx}`}
          renderItem={({ item }) => (
            <Pressable
              onPress={() => {
                triggerLightHaptic()
                onPlayHistoryTrack(item)
              }}
              accessibilityRole="button"
              accessibilityLabel={`Replay ${item.title} by ${item.artist}`}
              style={({ pressed }) => [styles.historyRow, pressed && styles.pressed]}
            >
              <Ionicons name="time-outline" size={16} color={THEME.textDim} />
              <ArtworkThumb
                artworkUri={item.artworkUri}
                seed={`${item.artist}:${item.title}`}
                size={40}
                radius={9}
              />
              <View style={styles.queueItemText}>
                <Text numberOfLines={1} style={styles.queueItemTitle}>
                  {item.title}
                </Text>
                <Text numberOfLines={1} style={styles.queueItemMeta}>
                  {item.artist} · {formatDuration(item.duration)}
                </Text>
              </View>
            </Pressable>
          )}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          initialNumToRender={12}
          maxToRenderPerBatch={10}
          windowSize={5}
          updateCellsBatchingPeriod={40}
          removeClippedSubviews={Platform.OS === 'android'}
        />
      )}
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
  anchorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 10,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    marginTop: 4,
    marginBottom: 10
  },
  anchorTitle: {
    fontFamily: FONT_FAMILY,
    fontSize: 14,
    fontWeight: '700'
  },
  anchorEqWrap: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: RADIUS.sm,
    backgroundColor: 'rgba(9, 10, 15, 0.36)'
  },
  subHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 8
  },
  modeSwitchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  subChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  subChipText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  clearBtn: {
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel,
    paddingHorizontal: 10,
    paddingVertical: 5
  },
  clearBtnText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  listContent: {
    paddingBottom: 16,
    gap: 4
  },
  swipeWrap: {
    position: 'relative',
    borderRadius: RADIUS.md,
    overflow: 'hidden'
  },
  swipeBackdrop: {
    backgroundColor: THEME.dangerSoft,
    borderRadius: RADIUS.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingRight: 18
  },
  queueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingVertical: 7,
    paddingLeft: 8,
    paddingRight: 4,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(16, 19, 29, 0.72)'
  },
  historyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: RADIUS.md,
    backgroundColor: 'rgba(16, 19, 29, 0.56)'
  },
  queueIdx: {
    width: 20,
    fontFamily: FONT_FAMILY,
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
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  queueItemMeta: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 1,
    fontVariant: ['tabular-nums']
  },
  rowActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 1
  },
  smallActionBtn: {
    width: 32,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm
  },
  actionDisabled: {
    opacity: 0.28
  },
  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 44,
    gap: 6
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14.5,
    fontWeight: '600'
  },
  emptyHint: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    textAlign: 'center',
    paddingHorizontal: 16
  }
})
