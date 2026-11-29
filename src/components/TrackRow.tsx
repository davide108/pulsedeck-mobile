import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { formatDuration } from '../shared/format'
import { ACCENT_PRESETS, type AccentPresetId, type MobileTrack } from '../shared/types'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

interface TrackRowProps {
  track: MobileTrack
  isActive: boolean
  isPlaying: boolean
  accentPreset: AccentPresetId
  onPress: () => void
  onToggleLike: () => void
  onMorePress: () => void
}

export function TrackRow({
  track,
  isActive,
  isPlaying,
  accentPreset,
  onPress,
  onToggleLike,
  onMorePress
}: TrackRowProps) {
  const accent = ACCENT_PRESETS[accentPreset]

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        isActive && {
          backgroundColor: accent.softBg,
          borderColor: accent.border
        },
        pressed && styles.pressed
      ]}
    >
      <View style={styles.left}>
        <ArtworkThumb
          artworkUri={track.artworkUri}
          seed={`${track.artist}:${track.title}`}
          size={46}
          radius={10}
        />
        <View style={styles.meta}>
          <View style={styles.titleRow}>
            {isActive && (
              <Ionicons
                name={isPlaying ? 'volume-high' : 'pause'}
                size={13}
                color={accent.glow}
                style={styles.playingIcon}
              />
            )}
            <Text
              numberOfLines={1}
              style={[styles.title, isActive && { color: accent.glow }]}
            >
              {track.title}
            </Text>
          </View>
          <Text numberOfLines={1} style={styles.subtitle}>
            {track.artist} · {formatDuration(track.duration)}
          </Text>
        </View>
      </View>

      <View style={styles.actions}>
        <Pressable
          onPress={(e) => {
            e.stopPropagation()
            onToggleLike()
          }}
          hitSlop={10}
          accessibilityLabel={track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons
            name={track.isLiked ? 'heart' : 'heart-outline'}
            size={19}
            color={track.isLiked ? THEME.rose : THEME.textDim}
          />
        </Pressable>

        <Pressable
          onPress={(e) => {
            e.stopPropagation()
            onMorePress()
          }}
          hitSlop={10}
          accessibilityLabel="Track options"
          style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
        >
          <Ionicons name="ellipsis-vertical" size={17} color={THEME.textMuted} />
        </Pressable>
      </View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginHorizontal: 12,
    marginVertical: 3,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'rgba(255,255,255,0.025)'
  },
  pressed: {
    opacity: 0.72
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 8
  },
  meta: {
    flex: 1,
    minWidth: 0
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center'
  },
  playingIcon: {
    marginRight: 5
  },
  title: {
    color: THEME.text,
    fontSize: 14,
    fontWeight: '600'
  },
  subtitle: {
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  iconBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10
  }
})
