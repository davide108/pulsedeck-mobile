import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
import { LinearGradient } from 'expo-linear-gradient'
import { useEffect, useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { shareTrackFile } from '../services/trackShare'
import { parseArtistList } from '../shared/artists'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkMosaic } from './ArtworkMosaic'
import { ArtworkThumb } from './ArtworkThumb'

/**
 * Unified track actions menu (`•••`) featuring quick queue/like controls,
 * Song Details, instant playlist saving, lyrics jump, artist/album navigation,
 * sharing, and library removal.
 */
export function TrackActionsModal() {
  const insets = useSafeAreaInsets()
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
  const activeTrackId = usePlayerStore((s) => s.activeTrack?.id ?? null)
  const playTrack = usePlayerStore((s) => s.playTrack)
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue)
  const addToQueue = usePlayerStore((s) => s.addToQueue)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)

  const [newPlaylistName, setNewPlaylistName] = useState('')
  const [feedback, setFeedback] = useState<string | null>(null)
  const [addedPlaylistIds, setAddedPlaylistIds] = useState<Set<number>>(() => new Set())
  const [sharing, setSharing] = useState(false)

  useEffect(() => {
    setFeedback(null)
    setNewPlaylistName('')
    setAddedPlaylistIds(new Set())
    setSharing(false)
  }, [track?.id])

  const close = () => {
    setFeedback(null)
    setNewPlaylistName('')
    setAddedPlaylistIds(new Set())
    setSharing(false)
    setActionTrack(null)
  }

  const artists = track ? parseArtistList(track.artist) : []

  const handleCreateAndAdd = async () => {
    if (!track) return
    const trimmed = newPlaylistName.trim()
    if (!trimmed) return
    triggerLightHaptic()
    const created = await createPlaylist(trimmed)
    await addTrackToPlaylist(created.id, track.id)
    setNewPlaylistName('')
    setAddedPlaylistIds((prev) => {
      const next = new Set(prev)
      next.add(created.id)
      return next
    })
    setFeedback(`Saved to "${created.name}"`)
  }

  const confirmRemoveFromLibrary = () => {
    if (!track) return
    Alert.alert(
      'Remove from Library',
      `Remove "${track.title}" from PulseDeck? Your audio file on storage stays untouched.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => {
            void removeTrackFromLibrary(track.id)
            close()
          }
        }
      ]
    )
  }

  return (
    <Modal
      visible={Boolean(track)}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={close}
    >
      <View style={styles.backdrop}>
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={close}
          accessibilityLabel="Close track actions"
        />
        <View
          style={[
            styles.sheet,
            {
              borderColor: palette.border,
              borderTopColor: THEME.dockHighlight
            }
          ]}
        >
          {track && (
            <>
              {track.artworkUri ? (
                <Image
                  source={{ uri: track.artworkUri }}
                  contentFit="cover"
                  blurRadius={26}
                  cachePolicy="memory-disk"
                  recyclingKey={track.artworkUri}
                  priority="low"
                  style={styles.headerBlurArt}
                />
              ) : null}
              <LinearGradient
                colors={[palette.ambientTop, 'rgba(11, 13, 20, 0.85)', '#0B0D14']}
                locations={[0, 0.45, 1]}
                pointerEvents="none"
                style={styles.headerFade}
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
                  accessibilityRole="button"
                  accessibilityLabel="Close track actions"
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={19} color={THEME.text} />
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

              <ScrollView
                style={styles.scroll}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 16) + 8 }}
                showsVerticalScrollIndicator={false}
              >
                {/* Quick-Action Bento Row */}
                <View style={styles.bentoRow}>
                  <Pressable
                    onPress={() => {
                      triggerLightHaptic()
                      playNextInQueue(track)
                      setFeedback('Playing next in queue')
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Play ${track.title} next`}
                    style={({ pressed }) => [styles.bentoBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="play-forward-outline" size={20} color={palette.glow} />
                    <Text style={styles.bentoLabel}>Play Next</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      triggerLightHaptic()
                      addToQueue(track)
                      setFeedback('Added to Up Next queue')
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Add ${track.title} to queue`}
                    style={({ pressed }) => [styles.bentoBtn, pressed && styles.pressed]}
                  >
                    <Ionicons name="add-circle-outline" size={20} color={palette.glow} />
                    <Text style={styles.bentoLabel}>Add Queue</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      triggerLightHaptic()
                      void toggleTrackLike(track.id)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={
                      track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'
                    }
                    accessibilityState={{ selected: track.isLiked }}
                    style={({ pressed }) => [
                      styles.bentoBtn,
                      track.isLiked && {
                        backgroundColor: THEME.roseSoft,
                        borderColor: THEME.roseBorder
                      },
                      pressed && styles.pressed
                    ]}
                  >
                    <Ionicons
                      name={track.isLiked ? 'heart' : 'heart-outline'}
                      size={20}
                      color={track.isLiked ? THEME.rose : THEME.text}
                    />
                    <Text
                      style={[
                        styles.bentoLabel,
                        track.isLiked && { color: THEME.rose }
                      ]}
                    >
                      {track.isLiked ? 'Liked' : 'Like'}
                    </Text>
                  </Pressable>
                </View>

                {/* Song Details & Metadata */}
                <Pressable
                  onPress={() => {
                    const target = track
                    triggerLightHaptic()
                    close()
                    setTimeout(() => {
                      void openTrackDetails(target)
                    }, 80)
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="Song details and metadata"
                  style={({ pressed }) => [
                    styles.detailsHighlightRow,
                    {
                      backgroundColor: palette.softBg,
                      borderColor: palette.border
                    },
                    pressed && styles.pressed
                  ]}
                >
                  <View
                    style={[
                      styles.detailsIconPill,
                      { backgroundColor: palette.primary }
                    ]}
                  >
                    <Ionicons
                      name="information-circle-outline"
                      size={18}
                      color={palette.onPrimary}
                    />
                  </View>
                  <View style={styles.detailsRowText}>
                    <Text style={styles.detailsRowTitle}>Song Details & Metadata</Text>
                    <Text style={styles.detailsRowSub}>
                      Tags, audio specs, file size & path
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={palette.glow} />
                </Pressable>

                {/* Save to Playlist */}
                <Text style={styles.sectionHeader}>SAVE TO PLAYLIST</Text>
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
                    accessibilityRole="button"
                    accessibilityLabel="Create playlist and add song"
                    style={({ pressed }) => [
                      styles.createBtn,
                      { backgroundColor: palette.primary },
                      pressed && styles.pressed
                    ]}
                  >
                    <Text style={[styles.createBtnText, { color: palette.onPrimary }]}>
                      Create
                    </Text>
                  </Pressable>
                </View>

                {playlists.length > 0 && (
                  <View style={styles.tonalGroup}>
                    {playlists.map((pl, idx) => {
                      const saved = addedPlaylistIds.has(pl.id)
                      return (
                        <Pressable
                          key={pl.id}
                          onPress={() => {
                            triggerSelectionHaptic()
                            void addTrackToPlaylist(pl.id, track.id).then(() => {
                              setAddedPlaylistIds((prev) => {
                                const next = new Set(prev)
                                next.add(pl.id)
                                return next
                              })
                              setFeedback(`Saved to "${pl.name}"`)
                            })
                          }}
                          accessibilityRole="button"
                          accessibilityLabel={`Save to playlist ${pl.name}`}
                          style={({ pressed }) => [
                            styles.playlistRow,
                            idx === playlists.length - 1 && styles.rowLast,
                            pressed && styles.pressed
                          ]}
                        >
                          <ArtworkMosaic
                            artworkUris={pl.artworkUris ?? []}
                            seed={pl.name}
                            size={34}
                            radius={8}
                          />
                          <View style={styles.playlistRowMeta}>
                            <Text numberOfLines={1} style={styles.actionLabel}>
                              {pl.name}
                            </Text>
                            <Text style={styles.playlistCountText}>
                              {pl.trackCount} track{pl.trackCount === 1 ? '' : 's'}
                            </Text>
                          </View>
                          <Ionicons
                            name={saved ? 'checkmark-circle' : 'add'}
                            size={20}
                            color={saved ? palette.glow : THEME.textMuted}
                          />
                        </Pressable>
                      )
                    })}
                  </View>
                )}

                {/* Navigation & More Actions */}
                <Text style={styles.sectionHeader}>EXPLORE & MORE</Text>
                <View style={styles.tonalGroup}>
                  <Pressable
                    onPress={() => {
                      const target = track
                      triggerLightHaptic()
                      close()
                      if (activeTrackId !== target.id) {
                        void playTrack(target)
                      }
                      setNowPlayingOpen(true, 'lyrics')
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`View lyrics for ${track.title}`}
                    style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                  >
                    <Ionicons
                      name="chatbubble-ellipses-outline"
                      size={19}
                      color={palette.glow}
                    />
                    <Text style={styles.actionLabel}>View Lyrics</Text>
                    <Ionicons name="chevron-forward" size={16} color={THEME.textDim} />
                  </Pressable>

                  {artists.map((artistName) => (
                    <Pressable
                      key={artistName}
                      onPress={() => {
                        triggerLightHaptic()
                        close()
                        setNowPlayingOpen(false)
                        setActiveTab('browse')
                        setBrowseSubTab('artists')
                        selectArtist(artistName)
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={`View artist ${artistName}`}
                      style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                    >
                      <Ionicons name="person-outline" size={19} color={THEME.text} />
                      <Text numberOfLines={1} style={styles.actionLabel}>
                        View Artist: {artistName}
                      </Text>
                      <Ionicons name="chevron-forward" size={16} color={THEME.textDim} />
                    </Pressable>
                  ))}

                  <Pressable
                    onPress={() => {
                      triggerLightHaptic()
                      close()
                      setNowPlayingOpen(false)
                      setActiveTab('browse')
                      setBrowseSubTab('albums')
                      selectAlbum(track.album)
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`View album ${track.album}`}
                    style={({ pressed }) => [styles.actionRow, pressed && styles.pressed]}
                  >
                    <Ionicons name="disc-outline" size={19} color={THEME.text} />
                    <Text numberOfLines={1} style={styles.actionLabel}>
                      View Album: {track.album}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color={THEME.textDim} />
                  </Pressable>

                  <Pressable
                    onPress={() => {
                      if (sharing) return
                      triggerLightHaptic()
                      setSharing(true)
                      void shareTrackFile(track).then((res) => {
                        setSharing(false)
                        if (!res.ok) {
                          Alert.alert(
                            'Unable to Share Track',
                            res.error ?? 'Could not access the audio file.'
                          )
                        }
                      })
                    }}
                    disabled={sharing}
                    accessibilityRole="button"
                    accessibilityLabel={`Share audio file for ${track.title}`}
                    style={({ pressed }) => [
                      styles.actionRow,
                      styles.rowLast,
                      pressed && styles.pressed
                    ]}
                  >
                    {sharing ? (
                      <ActivityIndicator size="small" color={palette.glow} />
                    ) : (
                      <Ionicons name="share-social-outline" size={19} color={THEME.text} />
                    )}
                    <Text style={styles.actionLabel}>
                      {sharing ? 'Preparing Track...' : 'Share Track'}
                    </Text>
                  </Pressable>
                </View>

                {/* Danger Action */}
                <Pressable
                  onPress={confirmRemoveFromLibrary}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove ${track.title} from library`}
                  style={({ pressed }) => [styles.dangerCardRow, pressed && styles.pressed]}
                >
                  <Ionicons name="trash-outline" size={19} color={THEME.danger} />
                  <Text style={[styles.actionLabel, { color: THEME.danger }]}>
                    Remove from PulseDeck Library
                  </Text>
                </Pressable>
              </ScrollView>
            </>
          )}
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(4, 5, 10, 0.78)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: '#0B0D14',
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderWidth: 1,
    maxHeight: '86%',
    overflow: 'hidden',
    position: 'relative'
  },
  headerBlurArt: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 190,
    opacity: 0.22
  },
  headerFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 200
  },
  grabberWrap: {
    alignItems: 'center',
    paddingTop: 10
  },
  grabber: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.24)'
  },
  summary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.divider
  },
  summaryText: {
    flex: 1,
    minWidth: 0
  },
  title: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 15.5,
    fontWeight: '700'
  },
  subtitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: 2
  },
  closeBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.07)',
    borderWidth: 1,
    borderColor: THEME.dockBorder,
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
    marginHorizontal: 18,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1
  },
  feedback: {
    fontFamily: FONT_FAMILY,
    fontSize: 12.5,
    fontWeight: '600'
  },
  scroll: {
    flexShrink: 1,
    paddingHorizontal: 18
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12
  },
  bentoBtn: {
    flex: 1,
    paddingVertical: 11,
    paddingHorizontal: 6,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceHigh,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5
  },
  bentoLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 11.5,
    fontWeight: '700'
  },
  detailsHighlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1
  },
  detailsIconPill: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center'
  },
  detailsRowText: {
    flex: 1,
    minWidth: 0
  },
  detailsRowTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '700'
  },
  detailsRowSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11.5,
    marginTop: 1
  },
  sectionHeader: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.0,
    marginTop: 16,
    marginBottom: 8
  },
  createRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8
  },
  input: {
    flex: 1,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceLow,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13.5
  },
  createBtn: {
    borderRadius: RADIUS.md,
    paddingHorizontal: 16,
    justifyContent: 'center'
  },
  createBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700'
  },
  tonalGroup: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceLow,
    paddingHorizontal: 12
  },
  playlistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.divider
  },
  playlistRowMeta: {
    flex: 1,
    minWidth: 0
  },
  playlistCountText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
    marginTop: 1
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 13,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.divider
  },
  rowLast: {
    borderBottomWidth: 0
  },
  actionLabel: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  dangerCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.dangerBorder,
    backgroundColor: THEME.dangerSoft
  }
})
