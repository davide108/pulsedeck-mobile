import { useEffect, useRef, type ReactNode } from 'react'
import {
  Pressable,
  type AccessibilityRole,
  type GestureResponderEvent,
  type Insets,
  type StyleProp,
  type ViewStyle
} from 'react-native'
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring
} from 'react-native-reanimated'
import { useReducedMotion } from '../hooks/useReducedMotion'

interface ScalePressButtonProps {
  onPress: (event: GestureResponderEvent) => void
  style?: StyleProp<ViewStyle>
  hitSlop?: number | Insets
  accessibilityLabel?: string
  accessibilityRole?: AccessibilityRole
  accessibilitySelected?: boolean
  disabled?: boolean
  pulseTrigger?: boolean
  pressedScale?: number
  children: ReactNode
}

/**
 * UI-thread spring-animated button for responsive tactile feedback.
 */
export function ScalePressButton({
  onPress,
  style,
  hitSlop = 8,
  accessibilityLabel,
  accessibilityRole = 'button',
  accessibilitySelected,
  disabled = false,
  pulseTrigger,
  pressedScale = 0.88,
  children
}: ScalePressButtonProps) {
  const reducedMotion = useReducedMotion()
  const scale = useSharedValue(1)
  const prevPulse = useRef(pulseTrigger)

  useEffect(() => {
    if (pulseTrigger !== undefined && pulseTrigger !== prevPulse.current) {
      prevPulse.current = pulseTrigger
      if (pulseTrigger && !reducedMotion) {
        scale.value = withSequence(
          withSpring(1.24, { damping: 14, stiffness: 360 }),
          withSpring(1, { damping: 16, stiffness: 260 })
        )
      }
    }
  }, [pulseTrigger, reducedMotion, scale])

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }]
  }))

  const handlePressIn = () => {
    if (reducedMotion || disabled) return
    scale.value = withSpring(pressedScale, { damping: 20, stiffness: 420 })
  }

  const handlePressOut = () => {
    if (reducedMotion) {
      scale.value = 1
      return
    }
    scale.value = withSpring(1, { damping: 16, stiffness: 280 })
  }

  return (
    <Pressable
      onPress={onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled}
      hitSlop={hitSlop}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{
        ...(accessibilitySelected !== undefined ? { selected: accessibilitySelected } : {}),
        ...(disabled ? { disabled: true } : {})
      }}
    >
      <Animated.View style={[style, animatedStyle]}>{children}</Animated.View>
    </Pressable>
  )
}
