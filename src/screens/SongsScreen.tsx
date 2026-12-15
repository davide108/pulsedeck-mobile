import Ionicons from '@expo/vector-icons/Ionicons'
import { useCallback, useMemo, useRef } from 'react'
import {
  ActivityIndicator,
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
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { buildShuffleOrder } from '../shared/playbackOrder'
import type { MobileTrack, TrackSortBy } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, THEME, TYPE } from '../theme/colors'

const SORT_OPTIONS: ReadonlyArray<{ id: TrackSortBy; label: string }> = [
  { id: 'title', label: 'Title' },
  { id: 'artist', label: 'Artist' },
  { id: 'addedAt', label: 'Recent' },
  { id: 'playCount', label: 'Plays' },
  { id: 'duration', label: 'Length' }
]

export function SongsScreen() {
  const folders = useLibraryStore((s) => s.folders)
  const tracks = useLibraryStore((s) => s.tracks)
  const searchQuery = useLibraryStore((s) => s.searchQuery)
  const sortBy = useLibraryStore((s) => s.sortBy)
  const sortDir = useLibraryStore((s) => s.sortDir)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scanFolderName = useLibraryStore((s) => s.scanFolderName)
  const scannedCount = useLibraryStore((s) => s.scannedCount)
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery)
  const setSort = useLibraryStore((s) => s.setSort)
  const setFoldersModalOpen = useLibraryStore((s) => s.setFoldersModalOpen)
  const addFolderAndScan = useLibraryStore((s) => s.addFolderAndScan)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const bottomInset = useBottomChromeInset()
  const reducedMotion = useReducedMotion()
  const listRef = useRef<FlatList<MobileTrack>>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const base = q
      ? tracks.filter(
          (t) =>
            t.title.toLowerCase().includes(q) ||
            t.artist.toLowerCase().includes(q) ||
            t.album.toLowerCase().includes(q)
        )
      : [...tracks]

    base.sort((a, b) => {
      let cmp = 0
      if (sortBy === 'title') {
        cmp = a.title.localeCompare(b.title) || a.artist.localeCompare(b.artist)
      } else if (sortBy === 'artist') {
        cmp = a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title)
      } else if (sortBy === 'addedAt') {
        cmp = a.addedAt - b.addedAt
      } else if (sortBy === 'playCount') {
        cmp = a.playCount - b.playCount
      } else {
        cmp = a.duration - b.duration
      }
      return sortDir === 'asc' ? cmp : -cmp
    })

    return base
  }, [tracks, searchQuery, sortBy, sortDir])

  const showAlphabetRail =
    filtered.length >= 25 &&
    (sortBy === 'title' || sortBy === 'artist') &&
    sortDir === 'asc'

  const alphabetMap = useMemo(
    () =>
      showAlphabetRail
        ? buildAlphabetIndexMap(filtered, (t) => (sortBy === 'artist' ? t.artist : t.title))
        : {},
    [filtered, showAlphabetRail, sortBy]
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
    if (filtered.length === 0) return
    triggerLightHaptic()
    if (usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(filtered[0], filtered)
  }

  const handleShufflePlay = () => {
    if (filtered.length === 0) return
    triggerLightHaptic()
    const order = buildShuffleOrder(filtered)
    const first = filtered.find((t) => t.id === order[0]) ?? filtered[0]
    if (!usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(first, filtered)
  }

  return (
    <View style={styles.root}>
      {/* Header */}
      <View style={styles.header}>
        <View>
          <Text style={styles.screenTitle}>Library</Text>
          <Text style={styles.screenSub}>
            {tracks.length} song{tracks.length === 1 ? '' : 's'} · {folders.length} folder
            {folders.length === 1 ? '' : 's'}
          </Text>
        </View>
        <View style={styles.headerActions}>
          <Pressable
            onPress={() => {
              triggerLightHaptic()
              setFoldersModalOpen(true)
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel="Manage music folders"
            style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
          >
            <Ionicons name="folder-open-outline" size={14} color={palette.glow} />
            <Text style={styles.pillBtnSecondaryText}>Folders</Text>
          </Pressable>
          {filtered.length > 0 && (
            <>
              <Pressable
                onPress={handlePlayAll}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Play all songs"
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
                onPress={handleShufflePlay}
                hitSlop={6}
                accessibilityRole="button"
                accessibilityLabel="Shuffle all songs"
                style={({ pressed }) => [styles.iconPillBtn, pressed && styles.pressed]}
              >
                <Ionicons name="shuffle" size={15} color={palette.glow} />
              </Pressable>
            </>
          )}
        </View>
      </View>

      {/* Search Bar */}
      <View style={styles.searchWrap}>
        <Ionicons name="search" size={16} color={THEME.textDim} />
        <TextInput
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholder="Search songs, artists, albums..."
          placeholderTextColor={THEME.textDim}
          style={styles.searchInput}
          returnKeyType="search"
        />
        {searchQuery.length > 0 && (
          <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
            <Ionicons name="close-circle" size={18} color={THEME.textMuted} />
          </Pressable>
        )}
      </View>

      {/* Sort Chips */}
      <View style={styles.sortStripWrap}>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.sortStrip}
        >
          {SORT_OPTIONS.map((opt) => {
            const active = sortBy === opt.id
            return (
              <Pressable
                key={opt.id}
                onPress={() => {
                  triggerSelectionHaptic()
                  setSort(opt.id)
                }}
                hitSlop={4}
                accessibilityRole="button"
                accessibilityLabel={`Sort by ${opt.label}`}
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
                  {active ? (sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                </Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      {/* Track List or Empty State */}
      {tracks.length === 0 ? (
        <View style={[styles.empty, { paddingBottom: bottomInset }]}>
          <View
            style={[
              styles.emptyBadge,
              {
                backgroundColor: palette.softBg,
                borderColor: palette.border,
                borderTopColor: THEME.glassHighlight
              }
            ]}
          >
            <Ionicons name="folder-open" size={34} color={palette.glow} />
          </View>
          <Text style={styles.emptyTitle}>Choose Music Folders</Text>
          <Text style={styles.emptyBody}>
            Pick one or more specific folders on your Android storage. PulseDeck reads titles, artists, cover art, and durations automatically.
          </Text>

          <Pressable
            onPress={() => void addFolderAndScan()}
            disabled={isScanning}
            style={({ pressed }) => [
              styles.primaryCta,
              { backgroundColor: palette.primary },
              pressed && styles.pressed
            ]}
          >
            {isScanning ? (
              <ActivityIndicator color={palette.onPrimary} size="small" />
            ) : (
              <Ionicons name="add-circle-outline" size={18} color={palette.onPrimary} />
            )}
            <Text style={[styles.primaryCtaText, { color: palette.onPrimary }]}>
              {isScanning
                ? `Scanning ${scanFolderName ?? 'folder'} (${scannedCount})...`
                : 'Add Music Folder'}
            </Text>
          </Pressable>

          {folders.length > 0 && (
            <Pressable
              onPress={() => setFoldersModalOpen(true)}
              style={({ pressed }) => [styles.secondaryCta, pressed && styles.pressed]}
            >
              <Ionicons name="settings-outline" size={16} color={THEME.text} />
              <Text style={styles.secondaryCtaText}>
                Manage {folders.length} Folder{folders.length === 1 ? '' : 's'}
              </Text>
            </Pressable>
          )}
        </View>
      ) : (
        <View style={styles.listHost}>
          <FlatList
            ref={listRef}
            data={filtered}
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
                onPress={() => void playTrack(item, filtered)}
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
                <Text style={styles.noMatchText}>No songs match &quot;{searchQuery}&quot;</Text>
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
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  screenTitle: {
    color: THEME.text,
    ...TYPE.display
  },
  screenSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999
  },
  pillBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  pillBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass
  },
  pillBtnSecondaryText: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12,
    fontWeight: '600'
  },
  iconPillBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    alignItems: 'center',
    justifyContent: 'center'
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 15,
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
    marginTop: 10,
    marginBottom: 6
  },
  sortStrip: {
    paddingHorizontal: 14,
    gap: 8
  },
  sortChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 999,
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
  listContent: {
    paddingBottom: 20
  },
  empty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
    gap: 12
  },
  emptyBadge: {
    width: 72,
    height: 72,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4
  },
  emptyTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 20,
    fontWeight: '700'
  },
  emptyBody: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 6
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 13,
    borderRadius: 14
  },
  primaryCtaText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700'
  },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    width: '100%',
    paddingVertical: 12,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass
  },
  secondaryCtaText: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  noMatch: {
    paddingVertical: 48,
    alignItems: 'center'
  },
  noMatchText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13.5
  }
})
