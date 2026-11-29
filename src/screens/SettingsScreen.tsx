import { Ionicons } from '@expo/vector-icons'
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View
} from 'react-native'
import { ACCENT_PRESETS, type AccentPresetId } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { THEME } from '../theme/colors'

const PRESET_LIST = Object.values(ACCENT_PRESETS)

export function SettingsScreen() {
  const tracks = useLibraryStore((s) => s.tracks)
  const playlists = useLibraryStore((s) => s.playlists)
  const skipShortClips = useLibraryStore((s) => s.skipShortClips)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scannedCount = useLibraryStore((s) => s.scannedCount)
  const permissionDenied = useLibraryStore((s) => s.permissionDenied)
  const setSkipShortClips = useLibraryStore((s) => s.setSkipShortClips)
  const scanDevice = useLibraryStore((s) => s.scanDevice)
  const importFiles = useLibraryStore((s) => s.importFiles)

  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const setAccentPreset = usePlayerStore((s) => s.setAccentPreset)
  const accent = ACCENT_PRESETS[accentPreset]

  const likedCount = tracks.filter((t) => t.isLiked).length

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Text style={styles.screenTitle}>Settings</Text>
      <Text style={styles.screenSub}>PulseDeck Mobile · Lightweight Edition</Text>

      {/* Library & Scanner Card */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Music Library</Text>
        <Text style={styles.cardDesc}>
          Index audio files from your device MediaStore or import tracks directly into app storage.
        </Text>

        {permissionDenied && (
          <View style={styles.warningBox}>
            <Ionicons name="alert-circle-outline" size={18} color="#FBBF24" />
            <Text style={styles.warningText}>
              Audio permission was denied. Enable Music & Audio access in Android App Settings, then tap Scan again.
            </Text>
          </View>
        )}

        <Pressable
          onPress={() => void scanDevice()}
          disabled={isScanning}
          style={[styles.primaryBtn, { backgroundColor: accent.primary }]}
        >
          {isScanning ? (
            <ActivityIndicator color="#FFFFFF" size="small" />
          ) : (
            <Ionicons name="scan" size={18} color="#FFFFFF" />
          )}
          <Text style={styles.primaryBtnText}>
            {isScanning ? `Scanning Device (${scannedCount})...` : 'Scan Device Music'}
          </Text>
        </Pressable>

        <Pressable onPress={() => void importFiles()} style={styles.secondaryBtn}>
          <Ionicons name="folder-open-outline" size={17} color={THEME.text} />
          <Text style={styles.secondaryBtnText}>Import Audio Files</Text>
        </Pressable>

        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={styles.switchLabel}>Skip clips shorter than 15s</Text>
            <Text style={styles.switchSub}>Ignores notification tones & short recordings</Text>
          </View>
          <Switch
            value={skipShortClips}
            onValueChange={setSkipShortClips}
            trackColor={{ false: '#2A2F42', true: accent.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Appearance */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Accent Theme</Text>
        <Text style={styles.cardDesc}>Choose the glow color for active playback and controls.</Text>
        <View style={styles.swatches}>
          {PRESET_LIST.map((preset) => {
            const active = preset.id === accentPreset
            return (
              <Pressable
                key={preset.id}
                onPress={() => setAccentPreset(preset.id as AccentPresetId)}
                style={[
                  styles.swatchChip,
                  active && {
                    borderColor: preset.glow,
                    backgroundColor: preset.softBg
                  }
                ]}
              >
                <View style={[styles.swatchDot, { backgroundColor: preset.primary }]} />
                <Text style={[styles.swatchLabel, active && { color: THEME.text }]}>
                  {preset.label}
                </Text>
              </Pressable>
            )
          })}
        </View>
      </View>

      {/* Stats & Info */}
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Library Overview</Text>
        <View style={styles.statsGrid}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{tracks.length}</Text>
            <Text style={styles.statLbl}>Songs</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: THEME.rose }]}>{likedCount}</Text>
            <Text style={styles.statLbl}>Liked</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={[styles.statVal, { color: accent.glow }]}>{playlists.length}</Text>
            <Text style={styles.statLbl}>Playlists</Text>
          </View>
        </View>
        <Text style={styles.footerNote}>
          PulseDeck Mobile v0.1.0 · Local playback, Liked Songs, playlists & LRCLIB synced lyrics.
        </Text>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1
  },
  content: {
    padding: 16,
    paddingBottom: 32,
    gap: 14
  },
  screenTitle: {
    color: THEME.text,
    fontSize: 24,
    fontWeight: '800'
  },
  screenSub: {
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: -10,
    marginBottom: 4
  },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.card,
    padding: 16,
    gap: 10
  },
  cardTitle: {
    color: THEME.text,
    fontSize: 16,
    fontWeight: '700'
  },
  cardDesc: {
    color: THEME.textMuted,
    fontSize: 12.5,
    lineHeight: 18
  },
  warningBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(245, 158, 11, 0.32)'
  },
  warningText: {
    flex: 1,
    color: '#FDE68A',
    fontSize: 12,
    lineHeight: 17
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 13
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700'
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  secondaryBtnText: {
    color: THEME.text,
    fontSize: 13,
    fontWeight: '600'
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)'
  },
  switchLabelWrap: {
    flex: 1
  },
  switchLabel: {
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  switchSub: {
    color: THEME.textDim,
    fontSize: 11.5,
    marginTop: 2
  },
  swatches: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8
  },
  swatchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 11,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: 'rgba(255,255,255,0.03)'
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6
  },
  swatchLabel: {
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  statsGrid: {
    flexDirection: 'row',
    gap: 10
  },
  statBox: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.035)',
    alignItems: 'center'
  },
  statVal: {
    color: THEME.text,
    fontSize: 20,
    fontWeight: '800'
  },
  statLbl: {
    color: THEME.textMuted,
    fontSize: 11.5,
    marginTop: 2
  },
  footerNote: {
    color: THEME.textDim,
    fontSize: 11.5,
    lineHeight: 16,
    marginTop: 4
  }
})
