import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context'
import { FoldersModal } from './src/components/FoldersModal'
import { MiniPlayerBar } from './src/components/MiniPlayerBar'
import { NowPlayingModal } from './src/components/NowPlayingModal'
import { TrackActionsModal } from './src/components/TrackActionsModal'
import { TrackDetailsModal } from './src/components/TrackDetailsModal'
import { BrowseScreen } from './src/screens/BrowseScreen'
import { LikedScreen } from './src/screens/LikedScreen'
import { PlaylistsScreen } from './src/screens/PlaylistsScreen'
import { SettingsScreen } from './src/screens/SettingsScreen'
import { SongsScreen } from './src/screens/SongsScreen'
import type { LibraryTab } from './src/shared/types'
import { useLibraryStore } from './src/store/useLibraryStore'
import { usePlayerStore } from './src/store/usePlayerStore'
import { RADIUS, THEME } from './src/theme/colors'

const TAB_ITEMS: ReadonlyArray<{
  id: LibraryTab
  label: string
  icon: keyof typeof Ionicons.glyphMap
  activeIcon: keyof typeof Ionicons.glyphMap
}> = [
  { id: 'songs', label: 'Songs', icon: 'musical-notes-outline', activeIcon: 'musical-notes' },
  { id: 'liked', label: 'Liked', icon: 'heart-outline', activeIcon: 'heart' },
  { id: 'browse', label: 'Browse', icon: 'disc-outline', activeIcon: 'disc' },
  { id: 'playlists', label: 'Playlists', icon: 'list-outline', activeIcon: 'list' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' }
]

export default function App() {
  const activeTab = useLibraryStore((s) => s.activeTab)
  const setActiveTab = useLibraryStore((s) => s.setActiveTab)
  const statusMessage = useLibraryStore((s) => s.statusMessage)
  const clearStatusMessage = useLibraryStore((s) => s.clearStatusMessage)
  const initLibrary = useLibraryStore((s) => s.initLibrary)

  const initPlayer = usePlayerStore((s) => s.initPlayer)
  const palette = usePlayerStore((s) => s.resolvedPalette)
  const playbackError = usePlayerStore((s) => s.playbackError)
  const clearPlaybackError = usePlayerStore((s) => s.clearPlaybackError)
  const updateState = usePlayerStore((s) => s.updateState)

  useEffect(() => {
    let cleanupPlayer: (() => void) | undefined
    let unmounted = false

    void initPlayer().then((fn) => {
      if (unmounted) fn()
      else cleanupPlayer = fn
    })
    void initLibrary()

    return () => {
      unmounted = true
      cleanupPlayer?.()
    }
  }, [initLibrary, initPlayer])

  const bannerMessage = playbackError || statusMessage

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
        <StatusBar style="light" />

        {/* Adaptive radial-like ambient glow layers */}
        <LinearGradient
          colors={[palette.ambientTop, 'rgba(9, 10, 15, 0)']}
          start={{ x: 0.08, y: 0.03 }}
          end={{ x: 0.72, y: 0.54 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={['rgba(9, 10, 15, 0)', palette.ambientBottom]}
          start={{ x: 0.28, y: 0.46 }}
          end={{ x: 0.92, y: 0.97 }}
          pointerEvents="none"
          style={StyleSheet.absoluteFill}
        />

        {updateState.status === 'available' && (
          <Pressable
            onPress={() => void Linking.openURL(updateState.downloadUrl || updateState.releaseUrl)}
            style={[
              styles.banner,
              {
                borderColor: palette.border,
                borderTopColor: THEME.glassHighlight,
                backgroundColor: palette.softBg
              }
            ]}
          >
            <Ionicons name="cloud-download-outline" size={16} color={palette.glow} />
            <Text numberOfLines={1} style={styles.bannerText}>
              Update v{updateState.latestVersion} ready — tap to download APK
            </Text>
            <Ionicons name="open-outline" size={15} color={palette.glow} />
          </Pressable>
        )}

        {bannerMessage && (
          <Pressable
            onPress={() => {
              clearPlaybackError()
              clearStatusMessage()
            }}
            style={[
              styles.banner,
              playbackError
                ? styles.bannerError
                : {
                    borderColor: palette.border,
                    borderTopColor: THEME.glassHighlight,
                    backgroundColor: palette.softBg
                  }
            ]}
          >
            <Text numberOfLines={2} style={styles.bannerText}>
              {bannerMessage}
            </Text>
            <Ionicons name="close" size={16} color={THEME.text} />
          </Pressable>
        )}

        <View style={styles.body}>
          {activeTab === 'songs' && <SongsScreen />}
          {activeTab === 'liked' && <LikedScreen />}
          {activeTab === 'browse' && <BrowseScreen />}
          {activeTab === 'playlists' && <PlaylistsScreen />}
          {activeTab === 'settings' && <SettingsScreen />}
        </View>

        <MiniPlayerBar />

        <View style={styles.tabBar} accessibilityRole="tablist">
          {TAB_ITEMS.map((tab) => {
            const active = activeTab === tab.id
            const activeColor = tab.id === 'liked' ? THEME.rose : palette.glow
            const activeBg = tab.id === 'liked' ? THEME.roseSoft : palette.softBg
            const activeBorder =
              tab.id === 'liked' ? THEME.roseBorder : palette.border
            return (
              <Pressable
                key={tab.id}
                onPress={() => setActiveTab(tab.id)}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  styles.tabBtn,
                  active && {
                    backgroundColor: activeBg,
                    borderColor: activeBorder
                  },
                  pressed && styles.tabPressed
                ]}
              >
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={21}
                  color={active ? activeColor : THEME.textDim}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabLabel,
                    { color: active ? activeColor : THEME.textDim }
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            )
          })}
        </View>

        <NowPlayingModal />
        <TrackActionsModal />
        <TrackDetailsModal />
        <FoldersModal />
      </SafeAreaView>
    </SafeAreaProvider>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: THEME.bg,
    overflow: 'hidden'
  },
  banner: {
    marginHorizontal: 14,
    marginTop: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 14,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8
  },
  bannerError: {
    borderColor: 'rgba(239, 68, 68, 0.45)',
    backgroundColor: 'rgba(239, 68, 68, 0.16)'
  },
  bannerText: {
    flex: 1,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '500'
  },
  body: {
    flex: 1
  },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginBottom: 8,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: THEME.border,
    borderTopColor: THEME.glassHighlight,
    backgroundColor: THEME.glassTabBar,
    paddingVertical: 6,
    paddingHorizontal: 6,
    gap: 4
  },
  tabBtn: {
    flex: 1,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    borderRadius: RADIUS.md + 2,
    borderWidth: 1,
    borderColor: 'transparent',
    gap: 3
  },
  tabPressed: {
    opacity: 0.78
  },
  tabLabel: {
    fontSize: 11,
    fontWeight: '600'
  }
})
