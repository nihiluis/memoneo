import { Trash2 } from "lucide-react-native"
import type React from "react"
import { useEffect } from "react"
import { View } from "react-native"
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from "react-native-reanimated"

import { BIN_TARGET } from "@/components/drag/dragState"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { usePalette } from "@/lib/theme/usePalette"

/** Turns the drawer's actions into a bin while a note is held. */
export function NoteBin({ children }: { children: React.ReactNode }) {
  const { t } = useI18n()
  const { ref, isOpen, isHovered, landedAt } = useDropArea(BIN_TARGET, "note")
  const { red } = usePalette()
  const open = useSharedValue(0)
  const wobble = useSharedValue(0)

  useEffect(() => {
    open.set(withSpring(isOpen ? 1 : 0, { mass: 1, stiffness: 300, damping: 20 }))
  }, [isOpen, open])
  useEffect(() => {
    if (isHovered) wobble.set(withSequence(withTiming(-14, { duration: 80 }), withSpring(0, { mass: 1, stiffness: 300, damping: 6 })))
  }, [isHovered, wobble])
  useEffect(() => {
    if (landedAt) wobble.set(withSequence(withTiming(18, { duration: 70 }), withSpring(0, { mass: 1, stiffness: 260, damping: 5 })))
  }, [landedAt, wobble])

  const actions = useAnimatedStyle(() => ({
    opacity: 1 - open.get(),
    transform: [{ translateY: open.get() * 14 }],
  }))
  const bin = useAnimatedStyle(() => ({
    opacity: open.get(),
    transform: [{ translateY: (1 - open.get()) * 24 }],
  }))
  const icon = useAnimatedStyle(() => ({ transform: [{ rotate: `${wobble.get()}deg` }] }))

  return (
    <View ref={ref}>
      <Animated.View pointerEvents={isOpen ? "none" : "auto"} style={actions}>
        {children}
      </Animated.View>
      <Animated.View
        aria-hidden={!isOpen}
        className="absolute inset-x-0 bottom-0 top-2 flex-row items-center justify-center gap-3 rounded-[17px] border-2 border-dashed border-muted-foreground/40"
        pointerEvents="none"
        style={[bin, isHovered && { backgroundColor: red.tint, borderColor: red.solid }]}
      >
        <Animated.View style={icon}>
          <Trash2 color={isHovered ? red.text : "#8b8b97"} size={24} />
        </Animated.View>
        <MText
          className="text-[15px] font-bold text-muted-foreground"
          style={isHovered ? { color: red.text } : undefined}
        >
          {t("drawer.dropToDelete")}
        </MText>
      </Animated.View>
    </View>
  )
}
