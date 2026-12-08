import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useState } from 'react'
import {
  Alert,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { TrackRow } from '../components/TrackRow'
import { WifiSyncImportModal } from '../components/WifiSyncImportModal'
import { buildShuffleOrder } from '../shared/playbackOrder'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { RADIUS, THEME, TYPE } from '../theme/colors'

export function PlaylistsScreen() {
  const playlists = useLibraryStore((s) => s.playlists)
  const selectedPlaylistId = useLibraryStore((s) => s.selectedPlaylistId)
  const playlistTracks = useLibraryStore((s) => s.playlistTracks)
  const selectPlaylist = useLibraryStore((s) => s.selectPlaylist)
  const createPlaylist = useLibraryStore((s) => s.createPlaylist)
  const deletePlaylist = useLibraryStore((s) => s.deletePlaylist)
  const removeTrackFromPlaylist = useLibraryStore((s) => s.removeTrackFromPlaylist)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)

  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playTrack = usePlayerStore((s) => s.playTrack)

  const [newName, setNewName] = useState('')
  const [importModalOpen, setImportModalOpen] = useState(false)

  const selectedPlaylist = playlists.find((p) => p.id === selectedPlaylistId) ?? null

  const handleCreate = async () => {
    const clean = newName.trim()
    if (!clean) return
    await createPlaylist(clean)
    setNewName('')
  }

  const confirmDelete = (playlistId: number, name: string) => {
    Alert.alert(
      'Delete Playlist',
      `Remove "${name}"? Your audio files stay untouched.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => void deletePlaylist(playlistId)
        }
      ]
    )
  }

  if (selectedPlaylist) {
    return (
      <View style={styles.root}>
        <View style={styles.drillHeader}>
          <Pressable
            onPress={() => void selectPlaylist(null)}
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <Ionicons name="chevron-back" size={20} color={THEME.text} />
            <Text style={styles.backLabel}>Playlists</Text>
          </Pressable>

          <View style={styles.headerActions}>
            {playlistTracks.length > 0 && (
              <>
                <Pressable
                  onPress={() => {
                    if (usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                    void playTrack(playlistTracks[0], playlistTracks)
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
                    const order = buildShuffleOrder(playlistTracks)
                    const first = playlistTracks.find((t) => t.id === order[0]) ?? playlistTracks[0]
                    if (!usePlayerStore.getState().shuffle) usePlayerStore.getState().toggleShuffle()
                    void playTrack(first, playlistTracks)
                  }}
                  style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
                >
                  <Ionicons name="shuffle" size={14} color={palette.glow} />
                </Pressable>
              </>
            )}
            <Pressable
              onPress={() => confirmDelete(selectedPlaylist.id, selectedPlaylist.name)}
              style={({ pressed }) => [styles.pillBtnSecondary, pressed && styles.pressed]}
            >
              <Ionicons name="trash-outline" size={15} color={THEME.danger} />
            </Pressable>
          </View>
        </View>

        <View style={[styles.playlistBanner, { borderColor: palette.border }]}>
          <LinearGradient
            colors={[palette.softBg, 'rgba(17, 19, 28, 0.25)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 1 }}
            pointerEvents="none"
            style={StyleSheet.absoluteFill}
          />
          <Text style={styles.playlistTitle}>{selectedPlaylist.name}</Text>
          <Text style={styles.playlistSub}>
            {playlistTracks.length} track{playlistTracks.length === 1 ? '' : 's'}
          </Text>
        </View>

        <FlatList
          data={playlistTracks}
          keyExtractor={(item) => String(item.id)}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              isActive={item.id === activeTrackId}
              isPlaying={item.id === activeTrackId && isPlaying}
              accentPreset={accentPreset}
              palette={palette}
              onPress={() => void playTrack(item, playlistTracks)}
              onToggleLike={() => void toggleTrackLike(item.id)}
              onRemovePress={() => void removeTrackFromPlaylist(selectedPlaylist.id, item.id)}
              removeAccessibilityLabel={`Remove ${item.title} from ${selectedPlaylist.name}`}
              onMorePress={() => setActionTrack(item)}
            />
          )}
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <View style={styles.empty}>
              <Text style={styles.emptyBody}>
                Tap ••• on any track in Library or Liked Songs to add it here.
              </Text>
            </View>
          }
        />
      </View>
    )
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <View style={styles.headerTitleCol}>
          <Text style={styles.screenTitle}>Playlists</Text>
          <Text style={styles.screenSub}>{playlists.length} saved</Text>
        </View>

        <Pressable
          onPress={() => setImportModalOpen(true)}
          hitSlop={6}
          accessibilityRole="button"
          accessibilityLabel="Import playlist from PC over Wi-Fi"
          style={({ pressed }) => [styles.importPillBtn, pressed && styles.pressed]}
        >
          <Ionicons name="wifi-outline" size={15} color={palette.glow} />
          <Text style={styles.importPillText}>Import from PC</Text>
        </Pressable>
      </View>

      <View style={styles.createRow}>
        <TextInput
          value={newName}
          onChangeText={setNewName}
          placeholder="Create a new playlist..."
          placeholderTextColor={THEME.textDim}
          style={styles.input}
          onSubmitEditing={() => void handleCreate()}
        />
        <Pressable
          onPress={() => void handleCreate()}
          accessibilityRole="button"
          accessibilityLabel="Create playlist"
          style={({ pressed }) => [
            styles.createBtn,
            { backgroundColor: palette.primary },
            pressed && styles.pressed
          ]}
        >
          <Ionicons name="add" size={22} color="#FFFFFF" />
        </Pressable>
      </View>

      <FlatList
        data={playlists}
        keyExtractor={(item) => String(item.id)}
        renderItem={({ item }) => (
          <View style={styles.playlistOuter}>
            <Pressable
              onPress={() => void selectPlaylist(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}, ${item.trackCount} track${item.trackCount === 1 ? '' : 's'}`}
              style={({ pressed }) => [styles.playlistRow, pressed && styles.playlistRowPressed]}
            >
              <View
                style={[
                  styles.playlistIcon,
                  { backgroundColor: palette.softBg, borderColor: palette.border }
                ]}
              >
                <Ionicons name="musical-notes" size={20} color={palette.glow} />
              </View>
              <View style={styles.playlistMeta}>
                <Text numberOfLines={1} style={styles.playlistName}>
                  {item.name}
                </Text>
                <Text style={styles.playlistCount}>
                  {item.trackCount} track{item.trackCount === 1 ? '' : 's'}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={THEME.textDim} />
            </Pressable>
            <View style={styles.playlistDivider} />
          </View>
        )}
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Ionicons name="list-outline" size={40} color={THEME.textDim} />
            <Text style={styles.emptyTitle}>No playlists yet</Text>
            <Text style={styles.emptyBody}>Create one above to group your favorite tracks.</Text>
          </View>
        }
      />

      <WifiSyncImportModal
        visible={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={(summary) => {
          setImportModalOpen(false)
          void selectPlaylist(summary.playlistId)
        }}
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
    paddingBottom: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12
  },
  headerTitleCol: {
    flex: 1,
    minWidth: 0
  },
  importPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass
  },
  importPillText: {
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '600'
  },
  screenTitle: {
    color: THEME.text,
    ...TYPE.display
  },
  screenSub: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2,
    fontVariant: ['tabular-nums']
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
    marginHorizontal: 16,
    marginBottom: 12
  },
  input: {
    flex: 1,
    minHeight: 46,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    color: THEME.text,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14
  },
  createBtn: {
    width: 48,
    minHeight: 46,
    borderRadius: RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center'
  },
  playlistOuter: {
    marginHorizontal: 10
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 64,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: RADIUS.md
  },
  playlistRowPressed: {
    backgroundColor: THEME.glassPanelPressed
  },
  playlistDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
    marginRight: 10,
    backgroundColor: THEME.divider
  },
  pressed: {
    opacity: 0.75
  },
  playlistIcon: {
    width: 46,
    height: 46,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  playlistMeta: {
    flex: 1,
    minWidth: 0
  },
  playlistName: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '600'
  },
  playlistCount: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  drillHeader: {
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 8,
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
  playlistBanner: {
    marginHorizontal: 14,
    marginBottom: 8,
    padding: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glass,
    overflow: 'hidden'
  },
  playlistTitle: {
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800'
  },
  playlistSub: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2,
    fontVariant: ['tabular-nums']
  },
  listContent: {
    paddingBottom: 20
  },
  empty: {
    paddingVertical: 60,
    paddingHorizontal: 28,
    alignItems: 'center',
    gap: 8
  },
  emptyTitle: {
    color: THEME.text,
    fontSize: 17,
    fontWeight: '700'
  },
  emptyBody: {
    color: THEME.textMuted,
    fontSize: 13.5,
    textAlign: 'center',
    lineHeight: 20
  }
})
