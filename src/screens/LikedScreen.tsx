import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useMemo, useState } from 'react'
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native'
import { TrackRow } from '../components/TrackRow'
import { useBottomChromeInset } from '../hooks/useBottomChromeInset'
import { formatCollectionDuration } from '../shared/format'
import { triggerLightHaptic } from '../shared/haptics'
import { buildShuffleOrder } from '../shared/playbackOrder'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { RADIUS, THEME } from '../theme/colors'

export function LikedScreen() {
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

  const likedTracks = useMemo(() => {
    return tracks
      .filter((t) => t.isLiked)
      .sort((a, b) => (b.likedAt ?? 0) - (a.likedAt ?? 0) || b.id - a.id)
  }, [tracks])

  const totalDurationSec = useMemo(
    () => likedTracks.reduce((sum, t) => sum + (t.duration || 0), 0),
    [likedTracks]
  )
  const durationText = formatCollectionDuration(totalDurationSec)

  const visibleTracks = useMemo(() => {
    const q = likedSearch.trim().toLowerCase()
    if (!q) return likedTracks
    return likedTracks.filter(
      (t) =>
        t.title.toLowerCase().includes(q) ||
        t.artist.toLowerCase().includes(q) ||
        t.album.toLowerCase().includes(q)
    )
  }, [likedSearch, likedTracks])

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
        <FlatList
          data={visibleTracks}
          keyExtractor={(item) => String(item.id)}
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
          contentContainerStyle={[styles.listContent, { paddingBottom: bottomInset }]}
          initialNumToRender={18}
          windowSize={9}
          ListEmptyComponent={
            <View style={styles.noMatch}>
              <Text style={styles.noMatchText}>
                No liked songs match &quot;{likedSearch.trim()}&quot;
              </Text>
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
  pressed: {
    opacity: 0.76
  },
  banner: {
    margin: 14,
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
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800'
  },
  sub: {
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
    color: THEME.text,
    fontSize: 13.5,
    paddingVertical: 0
  },
  noMatch: {
    paddingVertical: 44,
    alignItems: 'center',
    paddingHorizontal: 24
  },
  noMatchText: {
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
    color: THEME.text,
    fontSize: 18,
    fontWeight: '700'
  },
  emptyBody: {
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20
  },
  listContent: {
    paddingBottom: 20
  }
})
