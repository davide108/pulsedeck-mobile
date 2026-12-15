import Ionicons from '@expo/vector-icons/Ionicons'
import { useState } from 'react'
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View
} from 'react-native'
import { useBottomChromeInset } from '../hooks/useBottomChromeInset'
import { triggerSelectionHaptic } from '../shared/haptics'
import { APP_VERSION } from '../shared/semver'
import { ACCENT_PRESETS, type AccentPresetId } from '../shared/types'
import { useLibraryStore } from '../store/useLibraryStore'
import { usePlayerStore } from '../store/usePlayerStore'
import { FONT_FAMILY, RADIUS, THEME, TYPE } from '../theme/colors'

const PRESET_LIST = Object.values(ACCENT_PRESETS)

export function SettingsScreen() {
  const folders = useLibraryStore((s) => s.folders)
  const tracks = useLibraryStore((s) => s.tracks)
  const playlists = useLibraryStore((s) => s.playlists)
  const skipShortClips = useLibraryStore((s) => s.skipShortClips)
  const isScanning = useLibraryStore((s) => s.isScanning)
  const scanFolderName = useLibraryStore((s) => s.scanFolderName)
  const scannedCount = useLibraryStore((s) => s.scannedCount)
  const setSkipShortClips = useLibraryStore((s) => s.setSkipShortClips)
  const addFolderAndScan = useLibraryStore((s) => s.addFolderAndScan)
  const rescanAllFolders = useLibraryStore((s) => s.rescanAllFolders)
  const removeMusicFolder = useLibraryStore((s) => s.removeMusicFolder)

  const accentPreset = usePlayerStore((s) => s.accentPreset)
  const setAccentPreset = usePlayerStore((s) => s.setAccentPreset)
  const dynamicThemeEnabled = usePlayerStore((s) => s.dynamicThemeEnabled)
  const setDynamicThemeEnabled = usePlayerStore((s) => s.setDynamicThemeEnabled)
  const hapticsEnabled = usePlayerStore((s) => s.hapticsEnabled)
  const setHapticsEnabled = usePlayerStore((s) => s.setHapticsEnabled)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const bottomInset = useBottomChromeInset(24)
  const updateState = usePlayerStore((s) => s.updateState)
  const autoCheckUpdates = usePlayerStore((s) => s.autoCheckUpdates)
  const githubToken = usePlayerStore((s) => s.githubToken)
  const checkForUpdates = usePlayerStore((s) => s.checkForUpdates)
  const setAutoCheckUpdates = usePlayerStore((s) => s.setAutoCheckUpdates)
  const setGithubToken = usePlayerStore((s) => s.setGithubToken)

  const [showTokenInput, setShowTokenInput] = useState(false)
  const [tokenDraft, setTokenDraft] = useState(githubToken)

  const likedCount = tracks.filter((t) => t.isLiked).length

  const confirmRemoveFolder = (folderId: number, name: string) => {
    Alert.alert(
      'Remove Folder',
      `Remove "${name}" and its tracks from PulseDeck?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: () => void removeMusicFolder(folderId)
        }
      ]
    )
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={[styles.content, { paddingBottom: bottomInset }]}
    >
      <Text style={styles.screenTitle}>Settings</Text>
      <Text style={styles.screenSub}>PulseDeck Mobile v{APP_VERSION}</Text>

      {/* Music Folders Card */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View
            style={[
              styles.sectionIconBadge,
              { backgroundColor: palette.softBg, borderColor: palette.border }
            ]}
          >
            <Ionicons name="folder-open" size={16} color={palette.glow} />
          </View>
          <Text style={styles.cardTitle}>Music Folders</Text>
        </View>
        <Text style={styles.cardDesc}>
          Choose one or more folders on your phone. PulseDeck scans titles, artists, album art, and durations from your files.
        </Text>

        {folders.length > 0 && (
          <View style={styles.folderList}>
            {folders.map((folder, idx) => (
              <View
                key={folder.id}
                style={[styles.folderRow, idx === folders.length - 1 && styles.folderRowLast]}
              >
                <Ionicons name="folder" size={18} color={palette.glow} />
                <View style={styles.folderMeta}>
                  <Text numberOfLines={1} style={styles.folderName}>
                    {folder.name}
                  </Text>
                  <Text numberOfLines={1} style={styles.folderSub}>
                    {folder.displayPath} · {folder.trackCount} track
                    {folder.trackCount === 1 ? '' : 's'}
                  </Text>
                </View>
                <Pressable
                  onPress={() => confirmRemoveFolder(folder.id, folder.name)}
                  hitSlop={6}
                  accessibilityRole="button"
                  accessibilityLabel={`Remove folder ${folder.name}`}
                  style={({ pressed }) => [styles.iconActionBtn, pressed && styles.pressed]}
                >
                  <Ionicons name="trash-outline" size={18} color={THEME.danger} />
                </Pressable>
              </View>
            ))}
          </View>
        )}

        <Pressable
          onPress={() => void addFolderAndScan()}
          disabled={isScanning}
          style={({ pressed }) => [
            styles.primaryBtn,
            { backgroundColor: palette.primary },
            pressed && styles.pressed
          ]}
        >
          {isScanning ? (
            <ActivityIndicator color={palette.onPrimary} size="small" />
          ) : (
            <Ionicons name="folder-open" size={18} color={palette.onPrimary} />
          )}
          <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
            {isScanning
              ? `Scanning ${scanFolderName ?? 'folder'} (${scannedCount})...`
              : 'Add Music Folder'}
          </Text>
        </Pressable>

        {folders.length > 0 && (
          <Pressable
            onPress={() => void rescanAllFolders()}
            disabled={isScanning}
            style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
          >
            <Ionicons name="refresh" size={17} color={palette.glow} />
            <Text style={styles.secondaryBtnText}>Rescan All Folders</Text>
          </Pressable>
        )}

        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={styles.switchLabel}>Skip clips shorter than 15s</Text>
            <Text style={styles.switchSub}>Ignores notification tones & short recordings</Text>
          </View>
          <Switch
            value={skipShortClips}
            onValueChange={setSkipShortClips}
            accessibilityLabel="Skip clips shorter than 15 seconds"
            trackColor={{ false: '#2A2F42', true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Software Updates Card */}
      <View style={styles.card}>
        <View style={styles.updateHeader}>
          <View style={styles.cardHeaderRow}>
            <View
              style={[
                styles.sectionIconBadge,
                { backgroundColor: palette.softBg, borderColor: palette.border }
              ]}
            >
              <Ionicons name="cloud-download" size={16} color={palette.glow} />
            </View>
            <Text style={styles.cardTitle}>App Updates</Text>
          </View>
          <Text style={styles.versionPill}>v{APP_VERSION}</Text>
        </View>
        <Text style={styles.cardDesc}>
          Checks GitHub Releases (davide108/pulsedeck-mobile) for newer Android APKs.
        </Text>

        {updateState.message && (
          <View
            style={[
              styles.updateStatusBox,
              updateState.status === 'available' && {
                borderColor: palette.border,
                backgroundColor: palette.softBg
              }
            ]}
          >
            <Text style={styles.updateStatusText}>{updateState.message}</Text>
          </View>
        )}

        <Pressable
          onPress={() => void checkForUpdates()}
          disabled={updateState.status === 'checking'}
          style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
        >
          {updateState.status === 'checking' ? (
            <ActivityIndicator color={palette.glow} size="small" />
          ) : (
            <Ionicons name="cloud-download-outline" size={17} color={palette.glow} />
          )}
          <Text style={styles.secondaryBtnText}>
            {updateState.status === 'checking' ? 'Checking GitHub...' : 'Check for Updates'}
          </Text>
        </Pressable>

        {(updateState.status === 'available' || updateState.status === 'private-repo') && (
          <Pressable
            onPress={() => void Linking.openURL(updateState.downloadUrl || updateState.releaseUrl)}
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: palette.primary },
              pressed && styles.pressed
            ]}
          >
            <Ionicons name="open-outline" size={17} color={palette.onPrimary} />
            <Text style={[styles.primaryBtnText, { color: palette.onPrimary }]}>
              {updateState.status === 'available'
                ? `Download v${updateState.latestVersion}`
                : 'Open GitHub Releases in Browser'}
            </Text>
          </Pressable>
        )}

        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={styles.switchLabel}>Auto-check on startup</Text>
            <Text style={styles.switchSub}>Notify when a newer release exists</Text>
          </View>
          <Switch
            value={autoCheckUpdates}
            onValueChange={setAutoCheckUpdates}
            trackColor={{ false: '#2A2F42', true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Pressable
          onPress={() => {
            setTokenDraft(githubToken)
            setShowTokenInput((v) => !v)
          }}
          style={styles.tokenToggle}
        >
          <Text style={styles.tokenToggleText}>
            {showTokenInput ? 'Hide GitHub Token' : 'Configure GitHub Token (for private repo)'}
          </Text>
        </Pressable>

        {showTokenInput && (
          <View style={styles.tokenRow}>
            <TextInput
              value={tokenDraft}
              onChangeText={setTokenDraft}
              placeholder="ghp_... (read-only repo scope)"
              placeholderTextColor={THEME.textDim}
              secureTextEntry
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.tokenInput}
            />
            <Pressable
              onPress={() => {
                setGithubToken(tokenDraft)
                void checkForUpdates()
              }}
              style={({ pressed }) => [
                styles.tokenSaveBtn,
                { backgroundColor: palette.primary },
                pressed && styles.pressed
              ]}
            >
              <Text style={[styles.tokenSaveText, { color: palette.onPrimary }]}>Save</Text>
            </Pressable>
          </View>
        )}
      </View>

      {/* Appearance & Feel */}
      <View style={styles.card}>
        <View style={styles.updateHeader}>
          <View style={styles.cardHeaderRow}>
            <View
              style={[
                styles.sectionIconBadge,
                { backgroundColor: palette.softBg, borderColor: palette.border }
              ]}
            >
              <Ionicons name="color-wand" size={16} color={palette.glow} />
            </View>
            <Text style={styles.cardTitle}>Appearance & Feel</Text>
          </View>
          {palette.isDynamic && (
            <View
              style={[
                styles.dynamicBadge,
                { backgroundColor: palette.softBg, borderColor: palette.border }
              ]}
            >
              <Ionicons name="color-palette" size={12} color={palette.glow} />
              <Text style={[styles.dynamicBadgeText, { color: palette.glow }]}>
                Artwork Active
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.switchRow, styles.topSwitchRow]}>
          <View style={styles.switchLabelWrap}>
            <Text style={styles.switchLabel}>Adaptive Artwork Colors</Text>
            <Text style={styles.switchSub}>Match Album Art Colors for ambient glow & accents</Text>
          </View>
          <Switch
            value={dynamicThemeEnabled}
            onValueChange={(enabled) => {
              setDynamicThemeEnabled(enabled)
              triggerSelectionHaptic()
            }}
            accessibilityLabel="Adaptive artwork colors"
            trackColor={{ false: '#2A2F42', true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>

        <Text style={styles.cardDesc}>
          {dynamicThemeEnabled
            ? 'Base & fallback preset when a track has no album cover art.'
            : 'Choose the glow color for active playback and controls.'}
        </Text>

        <View style={styles.swatches}>
          {PRESET_LIST.map((preset) => {
            const active = preset.id === accentPreset
            return (
              <Pressable
                key={preset.id}
                onPress={() => {
                  setAccentPreset(preset.id as AccentPresetId)
                  triggerSelectionHaptic()
                }}
                style={({ pressed }) => [
                  styles.swatchChip,
                  active && {
                    borderColor: preset.glow,
                    backgroundColor: preset.softBg
                  },
                  pressed && styles.pressed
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

        <View style={styles.switchRow}>
          <View style={styles.switchLabelWrap}>
            <Text style={styles.switchLabel}>Haptic Feedback</Text>
            <Text style={styles.switchSub}>Subtle tactile ticks on tab switches and playback actions</Text>
          </View>
          <Switch
            value={hapticsEnabled}
            onValueChange={(enabled) => {
              setHapticsEnabled(enabled)
              if (enabled) {
                triggerSelectionHaptic()
              }
            }}
            accessibilityLabel="Haptic feedback"
            trackColor={{ false: '#2A2F42', true: palette.primary }}
            thumbColor="#FFFFFF"
          />
        </View>
      </View>

      {/* Stats */}
      <View style={styles.card}>
        <View style={styles.cardHeaderRow}>
          <View
            style={[
              styles.sectionIconBadge,
              { backgroundColor: palette.softBg, borderColor: palette.border }
            ]}
          >
            <Ionicons name="stats-chart" size={16} color={palette.glow} />
          </View>
          <Text style={styles.cardTitle}>Library Overview</Text>
        </View>
        <View style={styles.statsStrip}>
          <View style={styles.statCell}>
            <Text style={styles.statVal}>{tracks.length}</Text>
            <Text style={styles.statLbl}>Songs</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={[styles.statVal, { color: THEME.rose }]}>{likedCount}</Text>
            <Text style={styles.statLbl}>Liked</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.statCell}>
            <Text style={[styles.statVal, { color: palette.glow }]}>{playlists.length}</Text>
            <Text style={styles.statLbl}>Playlists</Text>
          </View>
        </View>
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
    ...TYPE.display
  },
  screenSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12.5,
    marginTop: -10,
    marginBottom: 4,
    fontVariant: ['tabular-nums']
  },
  card: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.surfaceLow,
    padding: 16,
    gap: 10
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10
  },
  sectionIconBadge: {
    width: 30,
    height: 30,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center'
  },
  cardTitle: {
    color: THEME.text,
    ...TYPE.title
  },
  cardDesc: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 13,
    lineHeight: 19
  },
  pressed: {
    opacity: 0.78
  },
  folderList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.divider
  },
  folderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: THEME.divider
  },
  folderRowLast: {
    borderBottomWidth: 0
  },
  iconActionBtn: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.sm
  },
  folderMeta: {
    flex: 1,
    minWidth: 0
  },
  folderName: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  folderSub: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 11.5,
    marginTop: 1
  },
  updateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  versionPill: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  dynamicBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1
  },
  dynamicBadgeText: {
    fontFamily: FONT_FAMILY,
    fontSize: 11,
    fontWeight: '700'
  },
  updateStatusBox: {
    padding: 10,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    backgroundColor: THEME.glassPanel
  },
  updateStatusText: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    lineHeight: 18
  },
  tokenToggle: {
    paddingTop: 4
  },
  tokenToggleText: {
    fontFamily: FONT_FAMILY,
    color: THEME.textDim,
    fontSize: 12,
    textDecorationLine: 'underline'
  },
  tokenRow: {
    flexDirection: 'row',
    gap: 8
  },
  tokenInput: {
    flex: 1,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel,
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 12.5
  },
  tokenSaveBtn: {
    borderRadius: 12,
    paddingHorizontal: 14,
    justifyContent: 'center'
  },
  tokenSaveText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 12.5,
    fontWeight: '700'
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    paddingVertical: 12,
    borderRadius: RADIUS.md
  },
  primaryBtnText: {
    fontFamily: FONT_FAMILY,
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700'
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 46,
    paddingVertical: 11,
    borderRadius: RADIUS.md,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel
  },
  secondaryBtnText: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13,
    fontWeight: '600'
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.06)'
  },
  topSwitchRow: {
    borderTopWidth: 0,
    paddingTop: 2,
    paddingBottom: 4
  },
  switchLabelWrap: {
    flex: 1
  },
  switchLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 13.5,
    fontWeight: '600'
  },
  switchSub: {
    fontFamily: FONT_FAMILY,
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
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassPanel
  },
  swatchDot: {
    width: 12,
    height: 12,
    borderRadius: 6
  },
  swatchLabel: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    fontWeight: '600'
  },
  statsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 6,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: THEME.divider
  },
  statCell: {
    flex: 1,
    paddingVertical: 8,
    alignItems: 'center'
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 30,
    backgroundColor: THEME.divider
  },
  statVal: {
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 22,
    fontWeight: '800',
    fontVariant: ['tabular-nums']
  },
  statLbl: {
    fontFamily: FONT_FAMILY,
    color: THEME.textMuted,
    fontSize: 12,
    marginTop: 2
  }
})
