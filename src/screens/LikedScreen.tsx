import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { useCallback, useMemo, useRef, useState } from 'react'
import {
  FlatList,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { AlphabetRail } from '../components/AlphabetRail'
import { TrackRow } from '../components/TrackRow'
import { useBottomChromeInset } from '../hooks/useBottomChromeInset'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { buildAlphabetIndexMap } from '../shared/alphabetIndex'
import { formatCollectionDuration } from '../shared/format'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { buildShuffleOrder } from '../shared/playbackOrder'
import type { MobileTrack, SortDir } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'

type LikedSortBy = 'likedAt' | 'title' | 'artist' | 'playCount' | 'duration'

const LIKED_SORT_OPTIONS: ReadonlyArray<{ id: LikedSortBy; label: string }> = [
  { id: 'likedAt', label: 'Recent' },
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'playCount', label: 'Plays' },
  { id: 'duration', label: 'Length' }
]

/**
 * Liked Songs screen featuring collection duration, inline search, sorting chips,
 * and A–Z fast-scroll rail when sorted ascending by Title or Artist.
 */
export function LikedScreen() {
  const reducedMotion = useReducedMotion()
  const tracks = useLibraryStore((s) => s.tracks)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const bottomInset = useBottomChromeInset()

  const [likedSearch, setLikedSearch] = useState('')
  const [likedSortBy, setLikedSortBy] = useState<LikedSortBy>('likedAt')
  const [likedSortDir, setLikedSortDir] = useState<SortDir>('desc')
  const listRef = useRef<FlatList<MobileTrack>>(null)

  const handleSortPress = (nextSortBy: LikedSortBy) => {
    triggerSelectionHaptic()
    if (likedSortBy === nextSortBy) {
      setLikedSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))
      return
    }
    setLikedSortBy(nextSortBy)
    setLikedSortDir(nextSortBy === 'likedAt' || nextSortBy === 'playCount' ? 'desc' : 'asc')
  }

  const likedTracks = useMemo(() => tracks.filter((t) => t.isLiked), [tracks])

  const totalDurationSec = useMemo(
    () => likedTracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    [likedTracks]
  )
  const durationText = formatCollectionDuration(totalDurationSec)

  const visibleTracks = useMemo(() => {
    const q = likedSearch.trim().toLowerCase()
    const base = q
      ? likedTracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        )
      : [...likedTracks]

    base.sort((a, b) => {
      let cmp = 0
      if (likedSortBy === 'likedAt') {
        cmp = (a.likedAt ?? 0) - (b.likedAt ?? 0) || a.id - b.id
      } else if (likedSortBy === 'title') {
        cmp = a.title.localeCompare(b.title) || a.artist.localeCompare(b.artist)
      } else if (likedSortBy === 'artist') {
        cmp = a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title)
      } else if (likedSortBy === 'playCount') {
        cmp = a.playCount - b.playCount
      } else {
        cmp = a.duration - b.duration
      }
      return likedSortDir === 'asc' ? cmp : -cmp
    })

    return base
  }, [likedSearch, likedSortBy, likedSortDir, likedTracks])

  const showAlphabetRail =
    visibleTracks.length >= 25 &&
    (likedSortBy === 'title' || likedSortBy === 'artist') &&
    likedSortDir === 'asc'

  const alphabetMap = useMemo(
    () =>
      showAlphabetRail
        ? buildAlphabetIndexMap(visibleTracks, (t) =>
            likedSortBy === 'artist' ? t.artist : t.title
          )
        : {},
    [likedSortBy, showAlphabetRail, visibleTracks]
  )

  const handleRailJump = useCallback(
    (index: number) => {
      listRef.current?.scrollToIndex({
        index,
        animated: !reducedMotion
      })
    },
    [reducedMotion]
  )

  const handlePlayAll = () => {
    if (visibleTracks.length === 0) return
    triggerLightHaptic()
    if (usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(visibleTracks[0], visibleTracks)
  }

  const handleShuffle = () => {
    if (visibleTracks.length === 0) return
    triggerLightHaptic()
    const order = buildShuffleOrder(visibleTracks)
    const first = visibleTracks.find((t) => t.id === order[0]) ?? visibleTracks[0]
    if (!usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(first, visibleTracks)
  }

  return (
    <View style={styles.root}>
      <View style={styles.banner}>
        <LinearGradient
          colors={['rgba(244, 63, 94, 0.2)', 'rgba(17, 19, 28, 0.35)']}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <View style={styles.bannerLeft}>
          <View style={styles.heartBadge}>
            <Ionicons name="heart" size={24} color={THEME.rose} />
          </View>
          <View>
            <Text style={styles.title}>Liked Songs</Text>
            <Text style={styles.sub}>
              {likedTracks.length} track{likedTracks.length === 1 ? '' : 's'}
              {durationText ? ` · ${durationText}` : ''}
            </Text>
          </View>
        </View>

        {visibleTracks.length > 0 && (
          <View style={styles.actions}>
            <Pressable
              onPress={handlePlayAll}
              style={({ pressed }) => [
                styles.pillBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Ionicons name="play" size={14} color={palette.onPrimary} />
              <Text style={[styles.pillBtnText, { color: palette.onPrimary }]}>Play</Text>
            </Pressable>
            <Pressable
              onPress={handleShuffle}
              style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
            >
              <Ionicons name="shuffle" size={14} color={palette.glow} />
            </Pressable>
          </View>
        )}
      </View>

      {likedTracks.length >= 10 && (
        <View style={styles.searchWrap}>
          <Ionicons name="search" size={16} color={THEME.textDim} />
          <TextInput
            value={likedSearch}
            onChangeText={setLikedSearch}
            placeholder="Search liked songs..."
            placeholderTextColor={THEME.textDim}
            style={styles.searchInput}
            returnKeyType="search"
          />
          {likedSearch.length > 0 && (
            <Pressable
              onPress={() => setLikedSearch('')}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="Clear liked songs search"
            >
              <Ionicons name="close-circle" size={18} color={THEME.textMuted} />
            </Pressable>
          )}
        </View>
      )}

      {likedTracks.length > 1 && (
        <View style={styles.sortStripWrap}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.sortStrip}
          >
            {LIKED_SORT_OPTIONS.map((opt) => {
              const active = likedSortBy === opt.id
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => handleSortPress(opt.id)}
                  hitSlop={4}
                  accessibilityRole="button"
                  accessibilityLabel={`Sort liked songs by ${opt.label}`}
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.sortChip,
                    active && {
                      backgroundColor: palette.softBg,
                      borderColor: palette.border,
                      borderTopColor: THEME.glassHighlight
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.sortLabel, active && { color: palette.glow }]}>
                    {opt.label}
                    {active ? (likedSortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                  </Text>
                </Pressable>
              )
            })}
          </ScrollView>
        </View>
      )}

      {likedTracks.length === 0 ? (
        <View style={[styles.empty, { paddingBottom: bottomInset }]}>
          <View style={styles.emptyBadge}>
            <Ionicons name="heart-outline" size={38} color={THEME.rose} />
          </View>
          <Text style={styles.emptyTitle}>No Liked Songs yet</Text>
          <Text style={styles.emptyBody}>
            Tap the heart icon on any song row, Mini Player, or Now Playing screen to save favorites here.
          </Text>
        </View>
      ) : (
        <View style={styles.listHost}>
          <FlatList
            ref={listRef}
            data={visibleTracks}
            keyExtractor={(item) => String(item.id)}
            onScrollToIndexFailed={(info) => {
              listRef.current?.scrollToOffset({
                offset: info.averageItemLength * info.index,
                animated: false
              })
            }}
            renderItem={({ item }) => (
              <TrackRow
                track={item}
                isActive={item.id === activeTrackId}
                isPlaying={item.id === activeTrackId && isPlaying}
                accentPreset={accentPreset}
                palette={palette}
                onPress={() => void playTrack(item, visibleTracks)}
                onToggleLike={() => void toggleTrackLike(item.id)}
                onMorePress={() => setActionTrack(item)}
              />
            )}
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: bottomInset },
              showAlphabetRail && styles.listRailPad
            ]}
            initialNumToRender={12}
            maxToRenderPerBatch={10}
            windowSize={5}
            updateCellsBatchingPeriod={40}
            removeClippedSubviews={Platform.OS === 'android'}
            ListEmptyComponent={
              <View style={styles.noMatch}>
                <Text style={styles.noMatchText}>
                  No liked songs match &quot;{likedSearch.trim()}&quot;
                </Text>
              </View>
            }
          />

          {showAlphabetRail && (
            <AlphabetRail
              indexMap={alphabetMap}
              palette={palette}
              bottomInset={bottomInset}
              onSelectIndex={handleRailJump}
            />
          )}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  pressed: {
    opacity: 0.76
  },
  banner: {
    margin: 14,
    marginBottom: 10,
    padding: 14,
    borderRadius: 19,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.34)',
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    overflow: 'hidden'
  },
  bannerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12
  },
  heartBadge: {
    width: 48,
    height: 48,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.36)',
    backgroundColor: THEME.roseSoft,
    alignItems: 'center',
    justifyContent: 'center'
  },
  title: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800'
  },
  sub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2,
    fontVariant: ['tabular-nums']
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginBottom: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass
  },
  searchInput: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    paddingVertical: 0
  },
  sortStripWrap: {
    marginBottom: 6
  },
  sortStrip: {
    paddingHorizontal: 14,
    gap: 8
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel
  },
  sortLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  listHost: {
    flex: 1,
    position: 'relative'
  },
  listRailPad: {
    paddingRight: 22
  },
  noMatch: {
    paddingVertical: 44,
    alignItems: 'center',
    paddingHorizontal: 24
  },
  noMatchText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center'
  },
  actions: {
    flexDirection: 'row',
    gap: 8
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 999
  },
  pillBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  pillBtnSecondary: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel,
    alignItems: 'center',
    justifyContent: 'center'
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    gap: 10
  },
  emptyBadge: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    borderColor: 'rgba(244, 63, 94, 0.35)',
    backgroundColor: THEME.roseSoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 18,
    fontWeight: '700'
  },
  emptyBody: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20
  },
  listContent: {
    paddingBottom: 20
  }
})
