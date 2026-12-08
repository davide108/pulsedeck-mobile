import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useMemo } from 'react'
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native'
import { ArtworkThumb } from '../components/ArtworkThumb'
import { TrackRow } from '../components/TrackRow'
import {
  normalizeArtistKey,
  parseArtistList,
  pickPreferredArtistDisplayName
} from '../shared/artists'
import { buildShuffleOrder } from '../shared/playbackOrder'
import type { MobileTrack } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { RADIUS, THEME, TYPE } from '../theme/colors'

interface GroupItem {
  key: string
  name: string
  tracks: MobileTrack[]
  artworkUri: string | null
}

export function BrowseScreen() {
  const tracks = useLibraryStore((s) => s.tracks)
  const subTab = useLibraryStore((s) => s.browseSubTab)
  const selectedArtist = useLibraryStore((s) => s.selectedArtist)
  const selectedAlbum = useLibraryStore((s) => s.selectedAlbum)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)
  const selectAlbum = useLibraryStore((s) => s.selectAlbum)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)

  const artistGroups = useMemo<GroupItem[]>(() => {
    const map = new Map<string, GroupItem>()
    for (const track of tracks) {
      const names = parseArtistList(track.artist)
      for (const name of names) {
        const key = normalizeArtistKey(name)
        const existing = map.get(key)
        if (!existing) {
          map.set(key, {
            key,
            name,
            tracks: [track],
            artworkUri: track.artworkUri
          })
        } else {
          existing.name = pickPreferredArtistDisplayName(existing.name, name)
          existing.tracks.push(track)
          if (!existing.artworkUri && track.artworkUri) {
            existing.artworkUri = track.artworkUri
          }
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [tracks])

  const albumGroups = useMemo<GroupItem[]>(() => {
    const map = new Map<string, GroupItem>()
    for (const track of tracks) {
      const albumName = track.album.trim() || 'Local Library'
      const key = albumName.toLocaleLowerCase()
      const existing = map.get(key)
      if (!existing) {
        map.set(key, {
          key,
          name: albumName,
          tracks: [track],
          artworkUri: track.artworkUri
        })
      } else {
        existing.tracks.push(track)
        if (!existing.artworkUri && track.artworkUri) {
          existing.artworkUri = track.artworkUri
        }
      }
    }
    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [tracks])

  const activeSelection =
    subTab === 'artists' && selectedArtist
      ? artistGroups.find(
          (g) => normalizeArtistKey(g.name) === normalizeArtistKey(selectedArtist)
        ) ?? null
      : subTab === 'albums' && selectedAlbum
        ? albumGroups.find(
            (g) => g.key === selectedAlbum.trim().toLocaleLowerCase()
          ) ?? null
        : null

  if (activeSelection) {
    const groupTracks = activeSelection.tracks
    return (
      <View style={styles.root}>
        <View style={styles.drillHeader}>
          <Pressable
            onPress={() => (subTab === 'artists' ? selectArtist(null) : selectAlbum(null))}
            hitSlop={8}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={20} color={THEME.text} />
            <Text style={styles.backLabel}>
              {subTab === 'artists' ? 'Artists' : 'Albums'}
            </Text>
          </Pressable>

          <View style={styles.headerActions}>
            <Pressable
              onPress={() => {
                if (groupTracks.length === 0) return
                if (usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                void playTrack(groupTracks[0], groupTracks)
              }}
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
              onPress={() => {
                if (groupTracks.length === 0) return
                const order = buildShuffleOrder(groupTracks)
                const first = groupTracks.find((t) => t.id === order[0]) ?? groupTracks[0]
                if (!usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                void playTrack(first, groupTracks)
              }}
              style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
            >
              <Ionicons name="shuffle" size={14} color={palette.glow} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.groupBanner, { borderColor: palette.border }]}>
          <LinearGradient
            colors={[palette.softBg, 'rgba(17, 19, 28, 0.25)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <ArtworkThumb
            artworkUri={activeSelection.artworkUri}
            seed={activeSelection.name}
            size={54}
            radius={14}
          />
          <View style={styles.groupBannerText}>
            <Text numberOfLines={1} style={styles.groupTitle}>
              {activeSelection.name}
            </Text>
            <Text style={styles.groupSub}>
              {groupTracks.length} track{groupTracks.length === 1 ? '' : 's'}
            </Text>
          </View>
        </View>

        <FlatList
          data={groupTracks}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={item.id === activeTrackId}
              isPlaying={item.id === activeTrackId && isPlaying}
              accentPreset={accentPreset}
              palette={palette}
              onPress={() => void playTrack(item, groupTracks)}
              onToggleLike={() => void toggleTrackLike(item.id)}
              onMorePress={() => setActionTrack(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
        />
      </View>
    )
  }

  const listData = subTab === 'artists' ? artistGroups : albumGroups

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.screenTitle}>Browse</Text>
        <View style={styles.segmented} accessibilityRole="tablist">
          <Pressable
            onPress={() => setBrowseSubTab('artists')}
            accessibilityRole="tab"
            accessibilityLabel={`Artists, ${artistGroups.length}`}
            accessibilityState={{ selected: subTab === 'artists' }}
            style={[
              styles.segBtn,
              subTab === 'artists' && {
                backgroundColor: palette.softBg,
                borderColor: palette.border
              }
            ]}
          >
            <Text style={[styles.segText, subTab === 'artists' && { color: palette.glow }]}>
              Artists ({artistGroups.length})
            </Text>
          </Pressable>
          <Pressable
            onPress={() => setBrowseSubTab('albums')}
            accessibilityRole="tab"
            accessibilityLabel={`Albums, ${albumGroups.length}`}
            accessibilityState={{ selected: subTab === 'albums' }}
            style={[
              styles.segBtn,
              subTab === 'albums' && {
                backgroundColor: palette.softBg,
                borderColor: palette.border
              }
            ]}
          >
            <Text style={[styles.segText, subTab === 'albums' && { color: palette.glow }]}>
              Albums ({albumGroups.length})
            </Text>
          </Pressable>
        </View>
      </View>

      <FlatList
        data={listData}
        keyExtractor={(item) => item.key}
        renderItem={({ item }) => (
          <View style={styles.groupOuter}>
            <Pressable
              onPress={() =>
                subTab === 'artists' ? selectArtist(item.name) : selectAlbum(item.name)
              }
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.tracks.length} track${item.tracks.length === 1 ? '' : 's'}`}
              style={({ pressed }) => [styles.groupRow, pressed && styles.groupRowPressed]}
            >
              <ArtworkThumb
                artworkUri={item.artworkUri}
                seed={item.name}
                size={48}
                radius={subTab === 'artists' ? 24 : RADIUS.sm}
              />
              <View style={styles.groupMeta}>
                <Text numberOfLines={1} style={styles.groupName}>
                  {item.name}
                </Text>
                <Text style={styles.groupCount}>
                  {item.tracks.length} track{item.tracks.length === 1 ? '' : 's'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textDim} />
            </Pressable>
            <View style={styles.groupDivider} />
          </View>
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Scan your music in Library or Settings first.</Text>
          </View>
        }
      />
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
    paddingBottom: 12,
    gap: 10
  },
  screenTitle: {
    color: THEME.text,
    ...TYPE.display
  },
  segmented: {
    flexDirection: 'row',
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    padding: 4,
    gap: 4
  },
  segBtn: {
    flex: 1,
    minHeight: 40,
    justifyContent: 'center',
    alignItems: 'center',
    borderRadius: RADIUS.sm,
    borderWidth: 1,
    borderColor: 'transparent'
  },
  segText: {
    color: THEME.textMuted,
    fontSize: 13,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  groupOuter: {
    marginHorizontal: 10
  },
  groupRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADIUS.md
  },
  groupRowPressed: {
    backgroundColor: THEME.glassPanelPressed
  },
  groupDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 70,
    marginRight: 10,
    backgroundColor: THEME.divider
  },
  pressed: {
    opacity: 0.75
  },
  groupMeta: {
    flex: 1,
    minWidth: 0
  },
  groupName: {
    color: THEME.text,
    fontSize: 14.5,
    fontWeight: '600'
  },
  groupCount: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  drillHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between'
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 4,
    paddingRight: 8
  },
  backLabel: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  headerActions: {
    flexDirection: 'row',
    gap: 8
  },
  pillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 7,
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
    backgroundColor: THEME.glass,
    alignItems: 'center',
    justifyContent: 'center'
  },
  groupBanner: {
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    overflow: 'hidden'
  },
  groupBannerText: {
    flex: 1,
    minWidth: 0
  },
  groupTitle: {
    color: THEME.text,
    fontSize: 18,
    fontWeight: '700'
  },
  groupSub: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  listContent: {
    paddingBottom: 20
  },
  empty: {
    paddingVertical: 60,
    alignItems: 'center'
  },
  emptyText: {
    color: THEME.textMuted,
    fontSize: 13.5
  }
})
