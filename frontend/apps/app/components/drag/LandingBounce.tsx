import type React from "react"
import { useEffect } from "react"
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated"

/** Squashes its content when something was dropped here. */
export function LandingBounce({ landedAt, children }: { landedAt: number; children: React.ReactNode }) {
  const squash = useSharedValue(0)
  useEffect(() => {
    // Rows are reused while scrolling, so an old landing must not play again.
    if (Date.now() - landedAt > 500) return
    squash.set(withSequence(
      withTiming(1, { duration: 80 }),
      withSpring(0, { mass: 1, stiffness: 320, damping: 7 })
    ))
  }, [landedAt, squash])
  const style = useAnimatedStyle(() => ({
    transform: [{ scaleX: 1 + squash.get() * 0.35 }, { scaleY: 1 - squash.get() * 0.35 }],
  }))
  return <Animated.View style={style}>{children}</Animated.View>
}
