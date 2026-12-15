import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { StatusBar } from 'expo-status-bar'
import { useEffect } from 'react'
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context'
import { FoldersModal } from './src/components/FoldersModal'
import { MiniPlayerBar } from './src/components/MiniPlayerBar'
import { MorphingTabBar } from './src/components/MorphingTabBar'
import { NowPlayingModal } from './src/components/NowPlayingModal'
import { TrackActionsModal } from './src/components/TrackActionsModal'
import { TrackDetailsModal } from './src/components/TrackDetailsModal'
import { BrowseScreen } from './src/screens/BrowseScreen'
import { LikedScreen } from './src/screens/LikedScreen'
import { PlaylistsScreen } from './src/screens/PlaylistsScreen'
import { SettingsScreen } from './src/screens/SettingsScreen'
import { SongsScreen } from './src/screens/SongsScreen'
import { useLibraryStore } from './src/store/useLibraryStore'
import { usePlayerStore } from './src/store/usePlayerStore'
import { FONT_FAMILY, THEME } from './src/theme/colors'

function AppShell() {
  const insets = useSafeAreaInsets()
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
    <View style={[styles.root, { paddingTop: insets.top }]}>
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

      <View pointerEvents="box-none" style={styles.bottomChrome}>
        <LinearGradient
          colors={['rgba(9, 10, 15, 0)', 'rgba(9, 10, 15, 0.72)', THEME.scrimBottom]}
          locations={[0, 0.45, 1]}
          pointerEvents="none"
          style={styles.bottomScrim}
        />
        <MiniPlayerBar />
        <MorphingTabBar
          activeTab={activeTab}
          onSelectTab={setActiveTab}
          palette={palette}
          bottomInset={insets.bottom}
        />
      </View>

      <NowPlayingModal />
      <TrackActionsModal />
      <TrackDetailsModal />
      <FoldersModal />
    </View>
  )
}

export default function App() {
  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <SafeAreaProvider>
        <AppShell />
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
    backgroundColor: THEME.bg
  },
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
    fontFamily: FONT_FAMILY,
    color: THEME.text,
    fontSize: 12.5,
    fontWeight: '500'
  },
  body: {
    flex: 1
  },
  bottomChrome: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0
  },
  bottomScrim: {
    position: 'absolute',
    top: -32,
    left: 0,
    right: 0,
    bottom: 0
  }
})
