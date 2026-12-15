import Ionicons from '@expo/vector-icons/Ionicons'
import { LinearGradient } from 'expo-linear-gradient'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { triggerSelectionHaptic } from '../shared/haptics'
import type { LibraryTab, ResolvedThemePalette } from '../shared/types'
import { FONT_FAMILY, RADIUS, THEME } from '../theme/colors'

interface TabItemConfig {
  id: LibraryTab
  label: string
  icon: keyof typeof Ionicons.glyphMap
  activeIcon: keyof typeof Ionicons.glyphMap
}

const TAB_ITEMS: ReadonlyArray<TabItemConfig> = [
  { id: 'songs', label: 'Songs', icon: 'musical-notes-outline', activeIcon: 'musical-notes' },
  { id: 'liked', label: 'Liked', icon: 'heart-outline', activeIcon: 'heart' },
  { id: 'browse', label: 'Browse', icon: 'disc-outline', activeIcon: 'disc' },
  { id: 'playlists', label: 'Playlists', icon: 'list-outline', activeIcon: 'list' },
  { id: 'settings', label: 'Settings', icon: 'settings-outline', activeIcon: 'settings' }
]

interface MorphingTabBarProps {
  activeTab: LibraryTab
  onSelectTab: (tab: LibraryTab) => void
  palette: ResolvedThemePalette
  bottomInset: number
}

/**
 * Floating smoked-glass navigation capsule where inactive tabs remain compact
 * icon buttons and the active tab springs open into an accent-tinted pill.
 */
export function MorphingTabBar({
  activeTab,
  onSelectTab,
  palette,
  bottomInset
}: MorphingTabBarProps) {
  const reducedMotion = useReducedMotion()
  const pillTransition = reducedMotion
    ? undefined
    : LinearTransition.springify().damping(22).stiffness(260).mass(0.85)

  return (
    <View
      style={[
        styles.capsule,
        { marginBottom: Math.max(bottomInset, 10) }
      ]}
    >
      <LinearGradient
        colors={['rgba(255, 255, 255, 0.09)', 'rgba(255, 255, 255, 0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.65 }}
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
      />

      <View style={styles.row} accessibilityRole="tablist">
        {TAB_ITEMS.map((tab) => {
          const active = activeTab === tab.id
          const activeColor = tab.id === 'liked' ? THEME.rose : palette.glow
          const activeBg = tab.id === 'liked' ? THEME.roseSoft : palette.softBg
          const activeBorder = tab.id === 'liked' ? THEME.roseBorder : palette.border

          return (
            <Animated.View
              key={tab.id}
              layout={pillTransition}
              style={active ? styles.itemActiveWrap : styles.itemInactiveWrap}
            >
              <Pressable
                onPress={() => {
                  if (!active) {
                    triggerSelectionHaptic()
                    onSelectTab(tab.id)
                  }
                }}
                hitSlop={4}
                accessibilityRole="tab"
                accessibilityLabel={tab.label}
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  active ? styles.activePill : styles.inactiveBtn,
                  active && {
                    backgroundColor: activeBg,
                    borderColor: activeBorder,
                    borderTopColor: THEME.dockHighlight
                  },
                  pressed && styles.pressed
                ]}
              >
                <Ionicons
                  name={active ? tab.activeIcon : tab.icon}
                  size={active ? 20 : 21}
                  color={active ? activeColor : THEME.textDim}
                />
                {active && (
                  <Animated.Text
                    entering={reducedMotion ? undefined : FadeIn.duration(140)}
                    exiting={reducedMotion ? undefined : FadeOut.duration(90)}
                    numberOfLines={1}
                    style={[styles.activeLabel, { color: activeColor }]}
                  >
                    {tab.label}
                  </Animated.Text>
                )}
              </Pressable>
            </Animated.View>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  capsule: {
    marginHorizontal: 14,
    padding: 5,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: THEME.dockBorder,
    borderTopColor: THEME.dockHighlight,
    backgroundColor: THEME.dockBg,
    overflow: 'hidden',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.42,
    shadowRadius: 18,
    elevation: 12
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4
  },
  itemActiveWrap: {
    flexShrink: 0
  },
  itemInactiveWrap: {
    flexShrink: 0
  },
  inactiveBtn: {
    minWidth: 46,
    minHeight: 48,
    paddingHorizontal: 10,
    borderRadius: RADIUS.pill,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center'
  },
  activePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: RADIUS.pill,
    borderWidth: 1
  },
  activeLabel: {
    fontFamily: FONT_FAMILY,
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.1
  },
  pressed: {
    opacity: 0.78
  }
})
