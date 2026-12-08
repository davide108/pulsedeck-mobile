import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { useState } from 'react'
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View
} from 'react-native'
import { parseArtistList } from '../shared/artists'
import { formatDuration } from '../shared/format'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

function formatSampleRateKhz(sampleRate: number | null): string {
  if (sampleRate === null || !Number.isFinite(sampleRate) || sampleRate <= 0) return '—'
  const khz = sampleRate / 1000
  return `${Number.isInteger(khz) ? String(khz) : khz.toFixed(1).replace(/\.0$/, '')} kHz`
}

function formatChannels(channels: number | null): string {
  if (channels === null || !Number.isFinite(channels) || channels <= 0) return '—'
  if (channels === 1) return '1 (Mono)'
  if (channels === 2) return '2 (Stereo)'
  return `${channels} ch`
}

function formatFileSizeMb(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '—'
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateTime(epochMs: number | null): string {
  if (epochMs === null || !Number.isFinite(epochMs) || epochMs <= 0) return 'Never'
  try {
    return new Date(epochMs).toLocaleString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  } catch {
    return new Date(epochMs).toISOString().slice(0, 16).replace('T', ' ')
  }
}

function formatReadablePath(uri: string): string {
  try {
    const decoded = decodeURIComponent(uri)
    if (decoded.startsWith('file://')) {
      return decoded.slice('file://'.length)
    }
    return decoded
  } catch {
    return uri
  }
}

interface DetailRowProps {
  label: string
  value: string
  isLast?: boolean
}

function DetailRow({ label, value, isLast = false }: DetailRowProps) {
  return (
    <View style={[styles.detailRow, isLast && styles.detailRowLast]}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text selectable style={styles.detailValue}>
        {value}
      </Text>
    </View>
  )
}

export function TrackDetailsModal() {
  const track = useLibraryStore((s) => s.detailsTrack)
  const setDetailsTrack = useLibraryStore((s) => s.setDetailsTrack)
  const palette = usePlayerStore((s) => s.resolvedPalette)

  const [showRawUri, setShowRawUri] = useState(false)

  const close = () => {
    setShowRawUri(false)
    setDetailsTrack(null)
  }

  const artists = track ? parseArtistList(track.artist) : []
  const displayPath = track
    ? showRawUri
      ? track.uri
      : formatReadablePath(track.uri)
    : ''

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

              <View style={styles.header}>
                <View style={styles.headerLeft}>
                  <View
                    style={[
                      styles.headerIconBadge,
                      { backgroundColor: palette.softBg, borderColor: palette.border }
                    ]}
                  >
                    <Ionicons
                      name="information-circle-outline"
                      size={18}
                      color={palette.glow}
                    />
                  </View>
                  <View>
                    <Text style={styles.headerTitle}>Song Details</Text>
                    <Text style={styles.headerSub} numberOfLines={1}>
                      {track.filename}
                    </Text>
                  </View>
                </View>

                <Pressable
                  onPress={close}
                  hitSlop={10}
                  accessibilityLabel="Close song details"
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={20} color={THEME.textMuted} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.scroll}
                contentContainerStyle={styles.scrollContent}
                showsVerticalScrollIndicator={false}
              >
                {/* Hero Card */}
                <View
                  style={[
                    styles.heroCard,
                    { borderColor: palette.border }
                  ]}
                >
                  <ArtworkThumb
                    artworkUri={track.artworkUri}
                    seed={`${track.artist}:${track.title}`}
                    size={76}
                    radius={16}
                  />
                  <View style={styles.heroText}>
                    <Text numberOfLines={2} style={styles.heroTitle}>
                      {track.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.heroArtist, { color: palette.glow }]}>
                      {artists.length > 0 ? artists.join(' · ') : track.artist}
                    </Text>
                    <Text numberOfLines={1} style={styles.heroAlbum}>
                      {track.album}
                    </Text>
                    <View style={styles.heroPills}>
                      <View
                        style={[
                          styles.metaBadge,
                          { backgroundColor: palette.softBg, borderColor: palette.border }
                        ]}
                      >
                        <Text style={[styles.metaBadgeText, { color: palette.glow }]}>
                          {formatDuration(track.duration)}
                        </Text>
                      </View>
                      {track.codec && (
                        <View style={styles.metaBadge}>
                          <Text style={styles.metaBadgeText}>{track.codec.toUpperCase()}</Text>
                        </View>
                      )}
                      {track.bitrate !== null && (
                        <View style={styles.metaBadge}>
                          <Text style={styles.metaBadgeText}>{track.bitrate} kbps</Text>
                        </View>
                      )}
                    </View>
                  </View>
                </View>

                {/* Tag Metadata */}
                <Text style={styles.sectionLabel}>TAGS & METADATA</Text>
                <View style={styles.glassSection}>
                  <DetailRow label="Title" value={track.title} />
                  <DetailRow
                    label={artists.length > 1 ? 'Artists' : 'Artist'}
                    value={artists.length > 0 ? artists.join(', ') : track.artist}
                  />
                  <DetailRow label="Album" value={track.album} />
                  <DetailRow label="Album Artist" value={track.albumArtist || '—'} />
                  <DetailRow label="Genre" value={track.genre || '—'} />
                  <DetailRow
                    label="Year"
                    value={track.year !== null ? String(track.year) : '—'}
                  />
                  <DetailRow
                    label="Track #"
                    value={track.trackNumber !== null ? String(track.trackNumber) : '—'}
                    isLast
                  />
                </View>

                {/* Technical Specs */}
                <Text style={styles.sectionLabel}>AUDIO & FILE</Text>
                <View style={styles.glassSection}>
                  <DetailRow
                    label="Format / Codec"
                    value={track.codec ? track.codec.toUpperCase() : '—'}
                  />
                  <DetailRow
                    label="Bitrate"
                    value={track.bitrate !== null ? `${track.bitrate} kbps` : '—'}
                  />
                  <DetailRow
                    label="Sample Rate"
                    value={formatSampleRateKhz(track.sampleRate)}
                  />
                  <DetailRow label="Channels" value={formatChannels(track.channels)} />
                  <DetailRow label="Duration" value={formatDuration(track.duration)} />
                  <DetailRow
                    label="File Size"
                    value={formatFileSizeMb(track.fileSize)}
                    isLast
                  />
                </View>

                {/* Playback History */}
                <Text style={styles.sectionLabel}>LIBRARY ACTIVITY</Text>
                <View style={styles.glassSection}>
                  <DetailRow label="Play Count" value={String(track.playCount)} />
                  <DetailRow label="Date Added" value={formatDateTime(track.addedAt)} />
                  <DetailRow
                    label="Last Played"
                    value={formatDateTime(track.lastPlayedAt)}
                    isLast
                  />
                </View>

                {/* File URI / Path */}
                <View style={styles.uriHeaderRow}>
                  <Text style={styles.sectionLabel}>FILE URI / PATH</Text>
                  <View style={styles.uriActions}>
                    <Pressable
                      onPress={() => setShowRawUri((v) => !v)}
                      style={({ pressed }) => [styles.uriChipBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.uriChipText}>
                        {showRawUri ? 'Decoded' : 'Raw URI'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        void Share.share({
                          message: track.uri,
                          title: track.filename
                        })
                      }
                      style={({ pressed }) => [
                        styles.uriChipBtn,
                        { borderColor: palette.border, backgroundColor: palette.softBg },
                        pressed && styles.pressed
                      ]}
                    >
                      <Ionicons name="share-outline" size={13} color={palette.glow} />
                      <Text style={[styles.uriChipText, { color: palette.glow }]}>Share</Text>
                    </Pressable>
                  </View>
                </View>
                <View style={styles.uriPill}>
                  <Text selectable style={styles.uriText}>
                    {displayPath}
                  </Text>
                </View>
              </ScrollView>

              <View style={styles.footer}>
                <Pressable
                  onPress={close}
                  style={({ pressed }) => [
                    styles.doneBtn,
                    { borderColor: palette.border, backgroundColor: palette.softBg },
                    pressed && styles.pressed
                  ]}
                >
                  <Text style={[styles.doneBtnText, { color: palette.glow }]}>Done</Text>
                </Pressable>
              </View>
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
    backgroundColor: 'rgba(4, 5, 10, 0.74)',
    justifyContent: 'flex-end'
  },
  sheet: {
    backgroundColor: THEME.glassElevated,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    borderWidth: 1,
    maxHeight: '86%',
    overflow: 'hidden'
  },
  sheetGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: THEME.border
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  headerIconBadge: {
    width: 34,
    height: 34,
    borderRadius: 11,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  headerTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '700'
  },
  headerSub: {
    color: THEME.textMuted,
    fontSize: 11.5,
    marginTop: 1
  },
  closeBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: THEME.glassPanel,
    borderWidth: 1,
    borderColor: THEME.border,
    alignItems: 'center',
    justifyContent: 'center'
  },
  pressed: {
    opacity: 0.72
  },
  scroll: {
    flexGrow: 0
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 12,
    gap: 10
  },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 12,
    borderRadius: 18,
    borderWidth: 1,
    backgroundColor: THEME.glassPanel
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 3
  },
  heroTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '800'
  },
  heroArtist: {
    fontSize: 13,
    fontWeight: '600'
  },
  heroAlbum: {
    color: THEME.textMuted,
    fontSize: 12
  },
  heroPills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4
  },
  metaBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255, 255, 255, 0.05)'
  },
  metaBadgeText: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  sectionLabel: {
    color: THEME.textDim,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.9,
    marginTop: 6,
    marginBottom: 2
  },
  glassSection: {
    borderRadius: 16,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel,
    paddingHorizontal: 14
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255, 255, 255, 0.06)'
  },
  detailRowLast: {
    borderBottomWidth: 0
  },
  detailLabel: {
    color: THEME.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
    width: 112
  },
  detailValue: {
    flex: 1,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums']
  },
  uriHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6
  },
  uriActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6
  },
  uriChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  uriChipText: {
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700'
  },
  uriPill: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(7, 9, 15, 0.65)',
    paddingHorizontal: 12,
    paddingVertical: 10
  },
  uriText: {
    color: THEME.textMuted,
    fontSize: 11.5,
    lineHeight: 17,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  },
  footer: {
    paddingHorizontal: 16,
    paddingTop: 10,
    paddingBottom: 20,
    borderTopWidth: 1,
    borderTopColor: THEME.border
  },
  doneBtn: {
    paddingVertical: 11,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  doneBtnText: {
    fontSize: 13.5,
    fontWeight: '700'
  }
})
