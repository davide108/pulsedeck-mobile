import Ionicons from '@expo/vector-icons/Ionicons'
import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { presetToResolvedPalette } from '../shared/artworkPalette'
import { formatDuration } from '../shared/format'
import { triggerLightHaptic } from '../shared/haptics'
import {
  ACCENT_PRESETS,
  type AccentPresetId,
  type MobileTrack,
  type ResolvedThemePalette
} from '../shared/types'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'
import { EqualizerBars } from './EqualizerBars'

interface TrackRowProps {
  track: MobileTrack
  isActive: boolean
  isPlaying: boolean
  accentPreset: AccentPresetId
  palette?: ResolvedThemePalette
  onPress: () => void
  onToggleLike: () => void
  onMorePress: () => void
  onRemovePress?: () => void
  removeAccessibilityLabel?: string
}

export const TrackRow = memo(function TrackRow({
  track,
  isActive,
  isPlaying,
  accentPreset,
  palette,
  onPress,
  onToggleLike,
  onMorePress,
  onRemovePress,
  removeAccessibilityLabel
}: TrackRowProps) {
  const activePalette = palette ?? presetToResolvedPalette(ACCENT_PRESETS[accentPreset])

  return (
    <View style={styles.outer}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${track.title} by ${track.artist}, ${formatDuration(track.duration)}`}
        accessibilityState={{ selected: isActive }}
        style={({ pressed }) => [
          styles.row,
          isActive && {
            backgroundColor: activePalette.softBg,
            borderColor: activePalette.border,
            borderTopColor: THEME.glassHighlight
          },
          pressed && !isActive && styles.rowPressed,
          pressed && isActive && styles.pressed
        ]}
      >
        <View style={styles.left}>
          <ArtworkThumb
            artworkUri={track.artworkUri}
            seed={`${track.artist}:${track.title}`}
            size={46}
            radius={RADIUS.sm}
          />
          <View style={styles.meta}>
            <View style={styles.titleRow}>
              {isActive && (
                <EqualizerBars
                  isPlaying={isPlaying}
                  color={activePalette.glow}
                  style={styles.playingIcon}
                />
              )}
              <Text
                numberOfLines={1}
                style={[styles.title, isActive && { color: activePalette.glow }]}
              >
                {track.title}
              </Text>
            </View>
            <View style={styles.subRow}>
              <Text numberOfLines={1} style={styles.artist}>
                {track.artist}
              </Text>
              <Text style={styles.durationDot}>·</Text>
              <Text style={styles.duration}>{formatDuration(track.duration)}</Text>
            </View>
          </View>
        </View>

        <View style={styles.actions}>
          <Pressable
            onPress={(e) => {
              e.stopPropagation()
              triggerLightHaptic()
              onToggleLike()
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={track.isLiked ? 'Remove from Liked Songs' : 'Save to Liked Songs'}
            accessibilityState={{ selected: track.isLiked }}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Ionicons
              name={track.isLiked ? 'heart' : 'heart-outline'}
              size={19}
              color={track.isLiked ? THEME.rose : THEME.textDim}
            />
          </Pressable>

          {onRemovePress && (
            <Pressable
              onPress={(e) => {
                e.stopPropagation()
                onRemovePress()
              }}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel={removeAccessibilityLabel ?? `Remove ${track.title}`}
              style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
            >
              <Ionicons name="remove-circle-outline" size={19} color={THEME.textDim} />
            </Pressable>
          )}

          <Pressable
            onPress={(e) => {
              e.stopPropagation()
              onMorePress()
            }}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={`More options for ${track.title}`}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Ionicons name="ellipsis-vertical" size={18} color={THEME.textMuted} />
          </Pressable>
        </View>
      </Pressable>
      {!isActive && <View style={styles.divider} />}
    </View>
  )
})

const styles = StyleSheet.create({
  outer: {
    marginHorizontal: 10
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 62,
    paddingVertical: 8,
    paddingLeft: 10,
    paddingRight: 4,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: 'transparent',
    backgroundColor: 'transparent'
  },
  rowPressed: {
    backgroundColor: THEME.glassPanelPressed
  },
  pressed: {
    opacity: 0.72
  },
  left: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginRight: 6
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
    flexShrink: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 14.5,
    fontWeight: '600'
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2.5,
    gap: 5
  },
  artist: {
    flexShrink: 1,
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5
  },
  durationDot: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 12
  },
  duration: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 12,
    fontVariant: ['tabular-nums']
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  iconBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 68,
    marginRight: 10,
    backgroundColor: THEME.divider
  }
})
