import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useState } from 'react'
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
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

export function TrackActionsModal() {
  const track = useLibraryStore((s) => s.actionTrack)
  const playlists = useLibraryStore((s) => s.playlists)
  const setActionTrack = useLibraryStore((s) => s.setActionTrack)
  const openTrackDetails = useLibraryStore((s) => s.openTrackDetails)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)
  const addTrackToPlaylist = useLibraryStore((s) => s.addTrackToPlaylist)
  const createPlaylist = useLibraryStore((s) => s.createPlaylist)
  const removeTrackFromLibrary = useLibraryStore((s) => s.removeTrackFromLibrary)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const setBrowseSubTab = useLibraryStore((s) => s.setBrowseSubTab)
  const selectArtist = useLibraryStore((s) => s.selectArtist)
  const selectAlbum = useLibraryStore((s) => s.selectAlbum)

  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue)
  const addToQueue = usePlayerStore((s) => s.addToQueue)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)

  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)

  useEffect(() => {
    setFeedback(null)
    setNewPlaylistName('')
  }, [track?.id])

  const close = () => {
    setFeedback(null)
    setNewPlaylistName('')
    setActionTrack(null)
  }

  const artists = track ? parseArtistList(track.artist) : []

  const handleCreateAndAdd = async () => {
    if (!track) return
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
      statusBarTranslucent
      onRequestClose={close}
    >
      <Pressable style={styles.backdrop} onPress={close}>
        <Pressable
          style={[
            styles.sheet,
            {
              borderColor: palette.border,
              borderTopColor: THEME.glassHighlight
            }
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          {track && (
            <>
              <LinearGradient
                colors={[palette.softBg, 'rgba(23, 26, 38, 0)']}
                start={{ x: 0, y: 0 }}
                end={{ x: 0.9, y: 0.7 }}
                pointerEvents="none"
                style={styles.sheetGlow}
              />

              <View style={styles.grabberWrap}>
                <View style={styles.grabber} />
              </View>

              {/* Track Summary */}
              <View style={styles.summary}>
                <ArtworkThumb
                  artworkUri={track.artworkUri}
                  seed={`${track.artist}:${track.title}`}
                  size={48}
                  radius={12}
                />
                <View style={styles.summaryText}>
                  <Text numberOfLines={1} style={styles.title}>
                    {track.title}
                  </Text>
                  <Text numberOfLines={1} style={styles.subtitle}>
                    {track.artist} · {track.album}
                  </Text>
                </View>
                <Pressable
                  onPress={close}
                  hitSlop={8}
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={19} color={THEME.textMuted} />
                </Pressable>
              </View>

              {feedback && (
                <View
                  style={[
                    styles.feedbackPill,
                    { backgroundColor: palette.softBg, borderColor: palette.border }
                  ]}
                >
                  <Ionicons name="checkmark-circle" size={15} color={palette.glow} />
                  <Text style={[styles.feedback, { color: palette.glow }]}>{feedback}</Text>
                </View>
              )}

              <ScrollView style={styles.scroll} showsVerticalScrollIndicator={false}>
                {/* Play Next */}
                <Pressable
                  onPress={() => {
                    playNextInQueue(track)
                    setFeedback('Queued to play next')
                  }}
                  style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                >
                  <Ionicons name="play-forward-outline" size={20} color={palette.glow} />
                  <Text style={styles.actionLabel}>Play Next</Text>
                </Pressable>

                {/* Add to Queue */}
                <Pressable
                  onPress={() => {
                    addToQueue(track)
                    setFeedback('Added to Up Next queue')
                  }}
                  style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                >
                  <Ionicons name="add-circle-outline" size={20} color={palette.glow} />
                  <Text style={styles.actionLabel}>Add to Queue</Text>
                </Pressable>

                {/* Like / Unlike */}
                <Pressable
                  onPress={() => {
                    void toggleTrackLike(track.id)
                  }}
                  style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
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

                {/* Song Details */}
                <Pressable
                  onPress={() => {
                    const target = track
                    close()
                    void openTrackDetails(target)
                  }}
                  style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                >
                  <Ionicons
                    name="information-circle-outline"
                    size={20}
                    color={palette.glow}
                  />
                  <Text style={styles.actionLabel}>Song Details</Text>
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
                    style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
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
                  style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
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
                    style={({ pressed }) => [
                      styles.createBtn,
                      { backgroundColor: palette.primary },
                      pressed && styles.pressed
                    ]}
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
                    style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                  >
                    <Ionicons name="list-outline" size={20} color={palette.glow} />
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
                  style={({ pressed }) => [
                    styles.actionRow,
                    styles.dangerRow,
                    pressed && styles.pressed
                  ]}
                >
                  <Ionicons name="trash-outline" size={20} color={THEME.danger} />
                  <Text style={[styles.actionLabel, { color: THEME.danger }]}>
                    Remove from PulseDeck Library
                  </Text>
                </Pressable>
              </ScrollView>
            </>
          )}
        </Pressable>
      </Pressable>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 5, 10, 0.72)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: THEME.glassElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '80%',
    paddingBottom: 22,
    overflow: 'hidden'
  },
  sheetGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 150
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.22)'
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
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
  closeBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: THEME.glassPanel,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  pressed: {
    opacity: 0.72
  },
  feedbackPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginHorizontal: 16,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1
  },
  feedback: {
    fontSize: 12.5,
    fontWeight: '600'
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
    borderBottomColor: 'rgba(255, 255, 255, 0.06)'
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
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel,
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
