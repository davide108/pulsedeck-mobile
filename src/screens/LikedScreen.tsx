import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useMemo } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { TrackRow } from '../components/TrackRow'
import { buildShuffleOrder } from '../shared/playbackOrder'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'

export function LikedScreen() {
  const tracks = useLibraryStore((s) => s.tracks)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)

  const likedTracks = useMemo(() => {
    return tracks
      .filter((t) => t.isLiked)
      .sort((a, b) => (b.likedAt ?? 0) - (a.likedAt ?? 0) || b.id - a.id)
  }, [tracks])

  const handlePlayAll = () => {
    if (likedTracks.length === 0) return
    if (usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(likedTracks[0], likedTracks)
  }

  const handleShuffle = () => {
    if (likedTracks.length === 0) return
    const order = buildShuffleOrder(likedTracks)
    const first = likedTracks.find((t) => t.id === order[0]) ?? likedTracks[0]
    if (!usePlayerStore.getState().shuffle) {
      usePlayerStore.getState().toggleShuffle()
    }
    void playTrack(first, likedTracks)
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
            </Text>
          </View>
        </View>

        {likedTracks.length > 0 && (
          <View style={styles.actions}>
            <Pressable
              onPress={handlePlayAll}
              style={({ pressed }) => [
                styles.pillBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Ionicons name="play" size={14} color="#FFFFFF" />
              <Text style={styles.pillBtnText}>Play</Text>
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

      {likedTracks.length === 0 ? (
        <View style={styles.empty}>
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
          data={likedTracks}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={item.id === activeTrackId}
              isPlaying={item.id === activeTrackId && isPlaying}
              accentPreset={accentPreset}
              palette={palette}
              onPress={() => void playTrack(item, likedTracks)}
              onToggleLike={() => void toggleTrackLike(item.id)}
              onMorePress={() => setActionTrack(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
          initialNumToRender={18}
          windowSize={9}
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
    marginTop: 2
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
