import Ionicons from '@expo/vector-icons/Ionicons'
import { Image } from 'expo-image'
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
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { parseArtistList } from '../shared/artists'
import { formatDuration } from '../shared/format'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

function formatSampleRateKhz(sampleRate: number | null): string {
  if (sampleRate === null || !Number.isFinite(sampleRate) || sampleRate <= 0) return '—'
  const khz = sampleRate / 1000
  return `${Number.isInteger(khz) ? String(khz) : khz.toFixed(1).replace(/\.0$/, '')} kHz`
}

function formatChannels(channels: number | null): string {
  if (channels === null || !Number.isFinite(channels) || channels <= 0) return '—'
  if (channels === 1) return 'Mono'
  if (channels === 2) return 'Stereo'
  return `${channels} ch`
}

function formatFileSizeMb(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return '—'
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function formatDateShort(epochMs: number | null): string {
  if (epochMs === null || !Number.isFinite(epochMs) || epochMs <= 0) return 'Never'
  try {
    return new Date(epochMs).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    })
  } catch {
    return new Date(epochMs).toISOString().slice(0, 10)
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

interface MetadataRowItem {
  label: string
  value: string
}

/**
 * Clean, opaque tonal track metadata sheet featuring an editorial artwork hero,
 * 3-tile audio specs bento strip, non-empty tag rows, activity strip, and file URI bar.
 */
export function TrackDetailsModal() {
  const insets = useSafeAreaInsets()
  const track = useLibraryStore((s) => s.detailsTrack)
  const setDetailsTrack = useLibraryStore((s) => s.setDetailsTrack)
  const palette = usePlayerStore((s) => s.resolvedPalette)

  const [showRawUri, setShowRawUri] = useState(false)

  const close = () => {
    triggerLightHaptic()
    setShowRawUri(false)
    setDetailsTrack(null)
  }

  const artists = track ? parseArtistList(track.artist) : []
  const displayPath = track
    ? showRawUri
      ? track.uri
      : formatReadablePath(track.uri)
    : ''

  const tagRows: MetadataRowItem[] = track
    ? [
        { label: 'Title', value: track.title },
        {
          label: artists.length > 1 ? 'Artists' : 'Artist',
          value: artists.length > 0 ? artists.join(', ') : track.artist
        },
        { label: 'Album', value: track.album },
        ...(track.albumArtist?.trim()
          ? [{ label: 'Album Artist', value: track.albumArtist.trim() }]
          : []),
        ...(track.genre?.trim() ? [{ label: 'Genre', value: track.genre.trim() }] : []),
        ...(track.year !== null ? [{ label: 'Year', value: String(track.year) }] : []),
        ...(track.trackNumber !== null
          ? [{ label: 'Track #', value: String(track.trackNumber) }]
          : [])
      ]
    : []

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
          accessibilityLabel="Dismiss track info"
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
              {/* Subtle atmospheric header behind top hero */}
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

              {/* Minimal Header */}
              <View style={styles.grabberWrap}>
                <View style={styles.grabber} />
              </View>

              <View style={styles.header}>
                <View style={styles.headerMeta}>
                  <Text style={styles.headerOverline}>TRACK INFO</Text>
                  <Text numberOfLines={1} style={styles.headerFilename}>
                    {track.filename}
                  </Text>
                </View>

                <Pressable
                  onPress={close}
                  hitSlop={10}
                  accessibilityRole="button"
                  accessibilityLabel="Close track info"
                  style={({ pressed }) => [styles.closeBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="close" size={20} color={THEME.text} />
                </Pressable>
              </View>

              <ScrollView
                style={styles.scroll}
                nestedScrollEnabled
                keyboardShouldPersistTaps="handled"
                contentContainerStyle={[
                  styles.scrollContent,
                  { paddingBottom: Math.max(insets.bottom, 20) + 12 }
                ]}
                showsVerticalScrollIndicator={false}
              >
                {/* Editorial Hero */}
                <View style={styles.heroRow}>
                  <View style={[styles.heroArtShadow, { shadowColor: palette.primary }]}>
                    <ArtworkThumb
                      artworkUri={track.artworkUri}
                      seed={`${track.artist}:${track.title}`}
                      size={88}
                      radius={18}
                    />
                  </View>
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
                  </View>
                </View>

                {/* 3-Tile Audio Spec Bento Strip */}
                <View style={styles.bentoRow}>
                  <View style={styles.bentoTile}>
                    <Text style={styles.bentoLabel}>FORMAT</Text>
                    <Text numberOfLines={1} style={styles.bentoVal}>
                      {track.codec ? track.codec.toUpperCase() : 'AUDIO'}
                    </Text>
                    <Text numberOfLines={1} style={styles.bentoSub}>
                      {formatChannels(track.channels)}
                    </Text>
                  </View>

                  <View style={styles.bentoTile}>
                    <Text style={styles.bentoLabel}>QUALITY</Text>
                    <Text numberOfLines={1} style={styles.bentoVal}>
                      {track.bitrate !== null ? `${track.bitrate} kbps` : '—'}
                    </Text>
                    <Text numberOfLines={1} style={styles.bentoSub}>
                      {formatSampleRateKhz(track.sampleRate)}
                    </Text>
                  </View>

                  <View style={styles.bentoTile}>
                    <Text style={styles.bentoLabel}>FILE</Text>
                    <Text numberOfLines={1} style={styles.bentoVal}>
                      {formatFileSizeMb(track.fileSize)}
                    </Text>
                    <Text numberOfLines={1} style={styles.bentoSub}>
                      {formatDuration(track.duration)}
                    </Text>
                  </View>
                </View>

                {/* Clean Tags Section */}
                <Text style={styles.sectionLabel}>METADATA</Text>
                <View style={styles.tonalSection}>
                  {tagRows.map((row, idx) => (
                    <View
                      key={row.label}
                      style={[
                        styles.detailRow,
                        idx === tagRows.length - 1 && styles.detailRowLast
                      ]}
                    >
                      <Text style={styles.detailLabel}>{row.label}</Text>
                      <Text style={styles.detailValue}>{row.value}</Text>
                    </View>
                  ))}
                </View>

                {/* Compact Activity Strip */}
                <Text style={styles.sectionLabel}>ACTIVITY</Text>
                <View style={styles.activityStrip}>
                  <View style={styles.activityCell}>
                    <Text style={[styles.activityVal, { color: palette.glow }]}>
                      {track.playCount}
                    </Text>
                    <Text style={styles.activityLbl}>Plays</Text>
                  </View>
                  <View style={styles.activityDivider} />
                  <View style={styles.activityCell}>
                    <Text numberOfLines={1} style={styles.activityValSmall}>
                      {formatDateShort(track.addedAt)}
                    </Text>
                    <Text style={styles.activityLbl}>Added</Text>
                  </View>
                  <View style={styles.activityDivider} />
                  <View style={styles.activityCell}>
                    <Text numberOfLines={1} style={styles.activityValSmall}>
                      {formatDateShort(track.lastPlayedAt)}
                    </Text>
                    <Text style={styles.activityLbl}>Last Played</Text>
                  </View>
                </View>

                {/* Streamlined File Location */}
                <View style={styles.uriHeaderRow}>
                  <Text style={styles.sectionLabel}>FILE LOCATION</Text>
                  <View style={styles.uriActions}>
                    <Pressable
                      onPress={() => {
                        triggerSelectionHaptic()
                        setShowRawUri((v) => !v)
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel={showRawUri ? 'Show decoded path' : 'Show raw URI'}
                      style={({ pressed }) => [styles.uriChipBtn, pressed && styles.pressed]}
                    >
                      <Text style={styles.uriChipText}>
                        {showRawUri ? 'Decoded' : 'Raw URI'}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => {
                        triggerLightHaptic()
                        void Share.share({
                          message: track.uri,
                          title: track.filename
                        })
                      }}
                      hitSlop={4}
                      accessibilityRole="button"
                      accessibilityLabel="Share file path"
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

                <View style={styles.uriCard}>
                  <Text selectable style={styles.uriText}>
                    {displayPath}
                  </Text>
                </View>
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
    maxHeight: '88%',
    overflow: 'hidden',
    position: 'relative'
  },
  headerBlurArt: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 220,
    opacity: 0.24
  },
  headerFade: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 230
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
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 12
  },
  headerMeta: {
    flex: 1,
    minWidth: 0
  },
  headerOverline: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.2
  },
  headerFilename: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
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
  scroll: {
    flexShrink: 1
  },
  scrollContent: {
    paddingHorizontal: 18,
    paddingTop: 4,
    gap: 12
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    paddingBottom: 4
  },
  heroArtShadow: {
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 10
  },
  heroText: {
    flex: 1,
    minWidth: 0,
    gap: 3
  },
  heroTitle: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: -0.3
  },
  heroArtist: {
    fontFamily: FONT_FAMILY,
    fontSize: 14.5,
    fontWeight: '600'
  },
  heroAlbum: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5
  },
  bentoRow: {
    flexDirection: 'row',
    gap: 8
  },
  bentoTile: {
    flex: 1,
    paddingHorizontal: 10,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceHigh,
    gap: 2
  },
  bentoLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.8
  },
  bentoVal: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '700',
    marginTop: 2,
    fontVariant: ['tabular-nums']
  },
  bentoSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11.5,
    fontVariant: ['tabular-nums']
  },
  sectionLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.0,
    marginTop: 4,
    marginBottom: -4
  },
  tonalSection: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceLow,
    paddingHorizontal: 14
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.divider
  },
  detailRowLast: {
    borderBottomWidth: 0
  },
  detailLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    fontWeight: '600',
    width: 104
  },
  detailValue: {
    flex: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'right',
    fontVariant: ['tabular-nums']
  },
  activityStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceLow,
    paddingVertical: 12
  },
  activityCell: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 6,
    gap: 2
  },
  activityDivider: {
    width: StyleSheet.hairlineWidth,
    height: 28,
    backgroundColor: THEME.divider
  },
  activityVal: {
    fontFamily: FONT_FAMILY,
    fontSize: 18,
    fontWeight: '800',
    fontVariant: ['tabular-nums']
  },
  activityValSmall: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums']
  },
  activityLbl: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11
  },
  uriHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4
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
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.surfaceHigh
  },
  uriChipText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11,
    fontWeight: '700'
  },
  uriCard: {
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    backgroundColor: '#07090E',
    paddingHorizontal: 12,
    paddingVertical: 11
  },
  uriText: {
    color: THEME.textMuted,
    fontSize: 11.5,
    lineHeight: 17,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace'
  }
})
