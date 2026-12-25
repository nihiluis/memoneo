import { useEffect, useState } from "react"
import { View } from "react-native"
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withTiming } from "react-native-reanimated"

import { MText } from "@/components/reusables/MText"
import { usePalette } from "@/lib/theme/usePalette"

export function RecordingTimer() {
  const { solid } = usePalette().red
  const [seconds, setSeconds] = useState(0)
  const pulse = useSharedValue(1)

  useEffect(() => {
    const startedAt = Date.now()
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250)
    pulse.set(withRepeat(withTiming(0.45, { duration: 600 }), -1, true))
    return () => clearInterval(timer)
  }, [pulse])
  const dot = useAnimatedStyle(() => ({ opacity: pulse.get(), transform: [{ scale: 0.7 + pulse.get() * 0.4 }] }))

  return (
    <View className="flex-row items-center gap-2 px-2">
      <Animated.View className="h-2.5 w-2.5 rounded-full" style={[{ backgroundColor: solid }, dot]} />
      <MText className="min-w-10 text-sm font-bold" style={{ fontVariant: ["tabular-nums"] }}>
        {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, "0")}
      </MText>
    </View>
  )
}
