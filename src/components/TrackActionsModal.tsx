import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { parseArtistList } from '../shared/artists'
import { ACCENT_PRESETS } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

export function TrackActionsModal() {
  const track = useLibraryStore((s) => s.actionTrack)
  const playlists = useLibraryStore((s) => s.playlists)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist)
  const createPlaylist = useLibraryStore((s) => s.createPlaylist)
  const removeTrackFromLibrary = useLibraryStore((s) => s.removeTrackFromLibrary)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)
  const selectAlbum = useLibraryStore((s) => s.selectAlbum)

  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const accent = ACCENT_PRESETS[accentPreset]

  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  if (!track) return null

  const close = () => {
    setFeedback(null)
    setNewPlaylistName('')
    setActionTrack(null)
  }

  const artists = parseArtistList(track.artist)

  const handleCreateAndAdd = async () => {
    const trimmed = newPlaylistName.trim()
    if (!trimmed) return
    const created = await createPlaylist(trimmed)
    await addTrackToPlaylist(created.id, track.id)
    setNewPlaylistName('')
    setFeedback(`Added to "${created.name}"`)
  }

  return (
    <Modal
      visible={Boolean(track)}
      transparent
      animationType="fade"
      onRequestClose={close}
    >
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          {/* Track Summary */}
          <View style={styles.summary}>
            <ArtworkThumb
              artworkUri={track.artworkUri}
              seed={`${track.artist}:${track.title}`}
              size={48}
              radius={10}
            />
            <View style={styles.summaryText}>
              <Text numberOfLines={1} style={styles.title}>
                {track.title}
              </Text>
              <Text numberOfLines={1} style={styles.subtitle}>
                {track.artist} · {track.album}
              </Text>
            </View>
            <Pressable onPress={close} hitSlop={8}>
              <Ionicons name="close" size={22} color={THEME.textMuted} />
            </Pressable>
          </View>

          {feedback && <Text style={[styles.feedback, { color: accent.glow }]}>{feedback}</Text>}

          <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
            {/* Like / Unlike */}
            <Pressable
              onPress={() => {
                void toggleTrackLike(track.id)
              }}
              style={styles.actionRow}
            >
              <Ionicons
                name={track.isLiked ? 'heart' : 'heart-outline'}
                size={20}
                color={track.isLiked ? THEME.rose : THEME.text}
              />
              <Text style={styles.actionLabel}>
                {track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
              </Text>
            </Pressable>

            {/* Jump to Artist(s) */}
            {artists.map((artistName) => (
              <Pressable
                key={artistName}
                onPress={() => {
                  close()
                  setNowPlayingOpen(false)
                  setActiveTab('browse')
                  setBrowseSubTab('artists')
                  selectArtist(artistName)
                }}
                style={styles.actionRow}
              >
                <Ionicons name="person-outline" size={20} color={THEME.text} />
                <Text numberOfLines={1} style={styles.actionLabel}>
                  View Artist: {artistName}
                </Text>
              </Pressable>
            ))}

            {/* Jump to Album */}
            <Pressable
              onPress={() => {
                close()
                setNowPlayingOpen(false)
                setActiveTab('browse')
                setBrowseSubTab('albums')
                selectAlbum(track.album)
              }}
              style={styles.actionRow}
            >
              <Ionicons name="disc-outline" size={20} color={THEME.text} />
              <Text numberOfLines={1} style={styles.actionLabel}>
                View Album: {track.album}
              </Text>
            </Pressable>

            {/* Add to Playlists */}
            <Text style={styles.sectionHeader}>ADD TO PLAYLIST</Text>
            <View style={styles.createRow}>
              <TextInput
                value={newPlaylistName}
                onChangeText={setNewPlaylistName}
                placeholder="New playlist name..."
                placeholderTextColor={THEME.textDim}
                style={styles.input}
                onSubmitEditing={() => void handleCreateAndAdd()}
              />
              <Pressable
                onPress={() => void handleCreateAndAdd()}
                style={[styles.createBtn, { backgroundColor: accent.primary }]}
              >
                <Text style={styles.createBtnText}>Create</Text>
              </Pressable>
            </View>

            {playlists.map((pl) => (
              <Pressable
                key={pl.id}
                onPress={() => {
                  void addTrackToPlaylist(pl.id, track.id).then(() => {
                    setFeedback(`Added to "${pl.name}"`)
                  })
                }}
                style={styles.actionRow}
              >
                <Ionicons name="list-outline" size={20} color={accent.glow} />
                <Text numberOfLines={1} style={styles.actionLabel}>
                  {pl.name} ({pl.trackCount})
                </Text>
              </Pressable>
            ))}

            {/* Remove from Library */}
            <Pressable
              onPress={() => {
                void removeTrackFromLibrary(track.id)
                close()
              }}
              style={[styles.actionRow, styles.dangerRow]}
            >
              <Ionicons name="trash-outline" size={20} color={THEME.danger} />
              <Text style={[styles.actionLabel, { color: THEME.danger }]}>
                Remove from PulseDeck Library
              </Text>
            </Pressable>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.68)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: '#121522',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderColor: THEME.border,
    maxHeight: '78%',
    paddingBottom: 22
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border
  },
  summaryText: {
    flex: 1,
    minWidth: 0
  },
  title: {
    color: THEME.text,
    fontSize: 15,
    fontWeight: '700'
  },
  subtitle: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  feedback: {
    fontSize: 12.5,
    fontWeight: '600',
    paddingHorizontal: 16,
    paddingTop: 10
  },
  scroll: {
    paddingHorizontal: 16
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.05)'
  },
  actionLabel: {
    flex: 1,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '500'
  },
  sectionHeader: {
    color: THEME.textDim,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginTop: 14,
    marginBottom: 8
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8
  },
  input: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255,255,255,0.05)',
    color: THEME.text,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13.5
  },
  createBtn: {
    borderRadius: 12,
    paddingHorizontal: 16,
    justifyContent: 'center'
  },
  createBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700'
  },
  dangerRow: {
    borderBottomWidth: 0,
    marginTop: 6
  }
})
