import { Ionicons } from '@expo/vector-icons'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { ACCENT_PRESETS } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'
import { ArtworkThumb } from './ArtworkThumb'

export function MiniPlayerBar() {
  const activeTrack = usePlayerStore((s) => s.activeTrack)
  const isPlaying = usePlayerStore((s) => s.isPlaying)
  const currentTime = usePlayerStore((s) => s.currentTime)
  const duration = usePlayerStore((s) => s.duration)
  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const togglePlayPause = usePlayerStore((s) => s.togglePlayPause)
  const skipNext = usePlayerStore((s) => s.skipNext)
  const stopPlayback = usePlayerStore((s) => s.stopPlayback)
  const setNowPlayingOpen = usePlayerStore((s) => s.setNowPlayingOpen)
  const toggleTrackLike = useLibraryStore((s) => s.toggleTrackLike)

  if (!activeTrack) return null

  const accent = ACCENT_PRESETS[accentPreset]
  const totalSec = duration > 0 ? duration : activeTrack.duration
  const progressPct = totalSec > 0 ? Math.min(100, Math.max(0, (currentTime / totalSec) * 100)) : 0

  return (
    <View style={styles.wrapper}>
      <Pressable
        onPress={() => setNowPlayingOpen(true)}
        style={({ pressed }) => [
          styles.card,
          { borderColor: accent.border },
          pressed && styles.pressed
        ]}
      >
        <View style={styles.progressTrack}>
          <View
            style={[
              styles.progressFill,
              { width: `${progressPct}%`, backgroundColor: accent.glow }
            ]}
          />
        </View>

        <View style={styles.content}>
          <ArtworkThumb
            artworkUri={activeTrack.artworkUri}
            seed={`${activeTrack.artist}:${activeTrack.title}`}
            size={42}
            radius={10}
          />

          <View style={styles.info}>
            <Text numberOfLines={1} style={styles.title}>
              {activeTrack.title}
            </Text>
            <Text numberOfLines={1} style={styles.artist}>
              {activeTrack.artist}
            </Text>
          </View>

          <View style={styles.controls}>
            <Pressable
              onPress={(e) => {
                e.stopPropagation()
                void toggleTrackLike(activeTrack.id)
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
            >
              <Ionicons
                name={activeTrack.isLiked ? 'heart' : 'heart-outline'}
                size={19}
                color={activeTrack.isLiked ? THEME.rose : THEME.textMuted}
              />
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation()
                void togglePlayPause()
              }}
              hitSlop={8}
              style={({ pressed }) => [
                styles.playBtn,
                { backgroundColor: accent.primary },
                pressed && styles.pressed
              ]}
            >
              <Ionicons
                name={isPlaying ? 'pause' : 'play'}
                size={17}
                color="#FFFFFF"
                style={isPlaying ? undefined : { marginLeft: 2 }}
              />
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation()
                void skipNext('manual-next')
              }}
              hitSlop={8}
              style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
            >
              <Ionicons name="play-skip-forward" size={19} color={THEME.text} />
            </Pressable>

            <Pressable
              onPress={(e) => {
                e.stopPropagation()
                void stopPlayback()
              }}
              hitSlop={8}
              accessibilityLabel="Stop playback and dismiss player"
              style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
            >
              <Ionicons name="close" size={18} color={THEME.textDim} />
            </Pressable>
          </View>
        </View>
      </Pressable>
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: 10,
    paddingBottom: 6,
    backgroundColor: THEME.bg
  },
  card: {
    borderRadius: 16,
    borderWidth: 1,
    backgroundColor: '#141826',
    overflow: 'hidden'
  },
  pressed: {
    opacity: 0.85
  },
  progressTrack: {
    height: 2.5,
    width: '100%',
    backgroundColor: 'rgba(255,255,255,0.08)'
  },
  progressFill: {
    height: '100%'
  },
  content: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 9,
    gap: 10
  },
  info: {
    flex: 1,
    minWidth: 0
  },
  title: {
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  artist: {
    color: THEME.textMuted,
    fontSize: 11.5,
    marginTop: 1
  },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2
  },
  btn: {
    width: 30,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 16
  },
  playBtn: {
    width: 33,
    height: 33,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 2
  }
})
