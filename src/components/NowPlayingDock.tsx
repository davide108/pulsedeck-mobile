import { Ionicons } from '@expo/vector-icons'
import { LinearGradient } from 'expo-linear-gradient'
import { Pressable, StyleSheet, View } from 'react-native'
import Animated, { FadeIn, FadeOut, LinearTransition } from 'react-native-reanimated'
import { useReducedMotion } from '../hooks/useReducedMotion'
import { triggerLightHaptic, triggerSelectionHaptic } from '../shared/haptics'
import type { ResolvedThemePalette } from '../shared/types'
import type { NowPlayingViewMode } from '../store/usePlayerStore'
import { RADIUS, THEME } from '../theme/colors'

interface ModeTabConfig {
  id: NowPlayingViewMode
  label: string
  icon: keyof typeof Ionicons.glyphMap
  activeIcon: keyof typeof Ionicons.glyphMap
}

const MODE_TABS: ReadonlyArray<ModeTabConfig> = [
  { id: 'artwork', label: 'Player', icon: 'musical-notes-outline', activeIcon: 'musical-notes' },
  { id: 'lyrics', label: 'Lyrics', icon: 'chatbubble-ellipses-outline', activeIcon: 'chatbubble-ellipses' },
  { id: 'queue', label: 'Queue', icon: 'list-outline', activeIcon: 'list' }
]

interface NowPlayingDockProps {
  activeView: NowPlayingViewMode
  onSelectView: (view: NowPlayingViewMode) => void
  onOpenDetails: () => void
  upcomingCount: number
  palette: ResolvedThemePalette
  bottomInset: number
}

/**
 * Floating smoked-glass action dock for Now Playing matching the main MorphingTabBar.
 */
export function NowPlayingDock({
  activeView,
  onSelectView,
  onOpenDetails,
  upcomingCount,
  palette,
  bottomInset
}: NowPlayingDockProps) {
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
        {MODE_TABS.map((tab) => {
          const active = activeView === tab.id
          const showQueueDot = tab.id === 'queue' && !active && upcomingCount > 0

          return (
            <Animated.View
              key={tab.id}
              layout={pillTransition}
              style={styles.itemWrap}
            >
              <Pressable
                onPress={() => {
                  if (!active) {
                    triggerSelectionHaptic()
                    onSelectView(tab.id)
                  }
                }}
                hitSlop={4}
                accessibilityRole="tab"
                accessibilityLabel={
                  tab.id === 'queue' && upcomingCount > 0
                    ? `${tab.label}, ${upcomingCount} upcoming`
                    : tab.label
                }
                accessibilityState={{ selected: active }}
                style={({ pressed }) => [
                  active ? styles.activePill : styles.inactiveBtn,
                  active && {
                    backgroundColor: palette.softBg,
                    borderColor: palette.border,
                    borderTopColor: THEME.dockHighlight
                  },
                  pressed && styles.pressed
                ]}
              >
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={active ? tab.activeIcon : tab.icon}
                    size={active ? 19 : 21}
                    color={active ? palette.glow : THEME.textDim}
                  />
                  {showQueueDot && (
                    <View
                      style={[styles.queueDot, { backgroundColor: palette.glow }]}
                    />
                  )}
                </View>

                {active && (
                  <Animated.Text
                    entering={reducedMotion ? undefined : FadeIn.duration(140)}
                    exiting={reducedMotion ? undefined : FadeOut.duration(90)}
                    numberOfLines={1}
                    style={[styles.activeLabel, { color: palette.glow }]}
                  >
                    {tab.label}
                  </Animated.Text>
                )}
              </Pressable>
            </Animated.View>
          )
        })}

        <Pressable
          onPress={() => {
            triggerLightHaptic()
            onOpenDetails()
          }}
          hitSlop={4}
          accessibilityRole="button"
          accessibilityLabel="Song technical details"
          style={({ pressed }) => [styles.inactiveBtn, pressed && styles.pressed]}
        >
          <Ionicons
            name="information-circle-outline"
            size={21}
            color={THEME.textDim}
          />
        </Pressable>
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
    gap: 6
  },
  itemWrap: {
    flexShrink: 0
  },
  iconWrap: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center'
  },
  queueDot: {
    position: 'absolute',
    top: -1,
    right: -4,
    width: 5,
    height: 5,
    borderRadius: 3
  },
  inactiveBtn: {
    minWidth: 48,
    minHeight: 48,
    paddingHorizontal: 12,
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
    gap: 7,
    minHeight: 48,
    paddingHorizontal: 16,
    borderRadius: RADIUS.pill,
    borderWidth: 1
  },
  activeLabel: {
    fontSize: 13.5,
    fontWeight: '700',
    letterSpacing: 0.1
  },
  pressed: {
    opacity: 0.78
  }
})
