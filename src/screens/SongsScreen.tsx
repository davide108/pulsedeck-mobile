import { Ionicons } from '@expo/vector-icons'
import { useMemo } from 'react'
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { TrackRow } from '../components/TrackRow'
import { buildShuffleOrder } from '../shared/playbackOrder'
import { ACCENT_PRESETS, type TrackSortBy } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'

const SORT_OPTIONS: ReadonlyArray<{ id: TrackSortBy; label: string }> = [
  { id: 'artist', label: 'Artist' },
  { id: 'title', label: 'Title' },
  { id: 'addedAt', label: 'Recent' },
  { id: 'playCount', label: 'Plays' },
  { id: 'duration', label: 'Length' }
]

export function SongsScreen() {
  const tracks = useLibraryStore((s) => s.tracks)
  const searchQuery = useLibraryStore((s) => s.searchQuery)
  const sortBy = useLibraryStore((s) => s.sortBy)
  const sortDir = useLibraryStore((s) => s.sortDir)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scannedCount = useLibraryStore((s) => s.scannedCount)
  const setSearchQuery = useLibraryStore((s) => s.setSearchQuery)
  const setSort = useLibraryStore((s) => s.setSort)
  const scanDevice = useLibraryStore((s) => s.scanDevice)
  const importFiles = useLibraryStore((s) => s.importFiles)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const accent = ACCENT_PRESETS[accentPreset]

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
      if (sortBy === 'title') cmp = a.title.localeCompare(b.title)
      else if (sortBy === 'artist') cmp = a.artist.localeCompare(b.artist) || a.title.localeCompare(b.title)
      else if (sortBy === 'addedAt') cmp = a.addedAt - b.addedAt
      else if (sortBy === 'playCount') cmp = a.playCount - b.playCount
      else cmp = a.duration - b.duration
      return sortDir === 'asc' ? cmp : -cmp
    })

    return base
  }, [tracks, searchQuery, sortBy, sortDir])

  const handlePlayAll = () => {
    if (filtered.length === 0) return
    if (usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(filtered[0], filtered)
  }

  const handleShufflePlay = () => {
    if (filtered.length === 0) return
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
          <Text style={styles.screenSub}>{tracks.length} songs on device</Text>
        </View>
        {filtered.length > 0 && (
          <View style={styles.headerActions}>
            <Pressable
              onPress={handlePlayAll}
              style={[styles.pillBtn, { backgroundColor: accent.primary }]}
            >
              <Ionicons name="play" size={14} color="#FFFFFF" />
              <Text style={styles.pillBtnText}>Play</Text>
            </Pressable>
            <Pressable onPress={handleShufflePlay} style={styles.pillBtnSecondary}>
              <Ionicons name="shuffle" size={14} color={accent.glow} />
              <Text style={styles.pillBtnSecondaryText}>Shuffle</Text>
            </Pressable>
          </View>
        )}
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
                onPress={() => setSort(opt.id)}
                style={[
                  styles.sortChip,
                  active && {
                    backgroundColor: accent.softBg,
                    borderColor: accent.border
                  }
                ]}
              >
                <Text style={[styles.sortLabel, active && { color: accent.glow }]}>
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
        <View style={styles.empty}>
          <View style={[styles.emptyBadge, { backgroundColor: accent.softBg, borderColor: accent.border }]}>
            <Ionicons name="musical-notes" size={34} color={accent.glow} />
          </View>
          <Text style={styles.emptyTitle}>Add your music</Text>
          <Text style={styles.emptyBody}>
            Scan your Android music folders or import local audio files directly into PulseDeck.
          </Text>

          <Pressable
            onPress={() => void scanDevice()}
            disabled={isScanning}
            style={[styles.primaryCta, { backgroundColor: accent.primary }]}
          >
            {isScanning ? (
              <ActivityIndicator color="#FFFFFF" size="small" />
            ) : (
              <Ionicons name="scan" size={18} color="#FFFFFF" />
            )}
            <Text style={styles.primaryCtaText}>
              {isScanning ? `Scanning (${scannedCount})...` : 'Scan Device Music'}
            </Text>
          </Pressable>

          <Pressable onPress={() => void importFiles()} style={styles.secondaryCta}>
            <Ionicons name="folder-open-outline" size={17} color={THEME.text} />
            <Text style={styles.secondaryCtaText}>Import Audio Files</Text>
          </Pressable>
        </View>
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={item.id === activeTrackId}
              isPlaying={item.id === activeTrackId && isPlaying}
              accentPreset={accentPreset}
              onPress={() => void playTrack(item, filtered)}
              onToggleLike={() => void toggleTrackLike(item.id)}
              onMorePress={() => setActionTrack(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
          initialNumToRender={18}
          windowSize={9}
          ListEmptyComponent={
            <View style={styles.noMatch}>
              <Text style={styles.noMatchText}>No songs match "{searchQuery}"</Text>
            </View>
          }
        />
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  header: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  screenTitle: {
    color: THEME.text,
    fontSize: 24,
    fontWeight: '800'
  },
  screenSub: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999
  },
  pillBtnText: {
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  pillBtnSecondary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card
  },
  pillBtnSecondaryText: {
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '600'
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginHorizontal: 14,
    marginTop: 4,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card
  },
  searchInput: {
    flex: 1,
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
    backgroundColor: THEME.card
  },
  sortLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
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
    color: THEME.text,
    fontSize: 20,
    fontWeight: '700'
  },
  emptyBody: {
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
    backgroundColor: THEME.card
  },
  secondaryCtaText: {
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  noMatch: {
    paddingVertical: 48,
    alignItems: 'center'
  },
  noMatchText: {
    color: THEME.textMuted,
    fontSize: 13.5
  }
})
