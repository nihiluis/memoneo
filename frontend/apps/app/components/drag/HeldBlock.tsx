import { FileText, ListChecks, Target } from "lucide-react-native"
import { StyleSheet } from "react-native"
import Animated, { useAnimatedStyle, type SharedValue } from "react-native-reanimated"
import { Path, Svg } from "react-native-svg"

import { MText } from "@/components/reusables/MText"
import { usePalette } from "@/lib/theme/usePalette"

import type { DragItem } from "./dragState"

export const BLOCK_HEIGHT = 50
export const BALL_SIZE = 46

const icons = { note: FileText, line: ListChecks, goal: Target }

export type BlockMotion = {
  x: SharedValue<number>
  y: SharedValue<number>
  tilt: SharedValue<number>
  scale: SharedValue<number>
  opacity: SharedValue<number>
  /** 0 is the block, 1 is a ball of crumpled paper. */
  crumple: SharedValue<number>
}

/** The thick block that a picked up item turns into. */
export function HeldBlock({ item, width, motion }: { item: DragItem; width: number; motion: BlockMotion }) {
  const color = usePalette()[item.color]
  const { x, y, tilt, scale, opacity, crumple } = motion

  const placement = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [
      { translateX: x.value },
      { translateY: y.value },
      { rotate: `${tilt.value}deg` },
      { scale: scale.value },
    ],
  }))
  const block = useAnimatedStyle(() => ({
    opacity: 1 - crumple.value,
    transform: [
      { scaleX: 1 - crumple.value * (1 - BALL_SIZE / width) },
      { scaleY: 1 - crumple.value * (1 - BALL_SIZE / BLOCK_HEIGHT) },
    ],
  }))
  const ball = useAnimatedStyle(() => ({
    opacity: crumple.value,
    transform: [{ scale: 1.5 - crumple.value * 0.5 }],
  }))
  const Icon = icons[item.kind]

  return (
    <Animated.View pointerEvents="none" style={[styles.placement, { width }, placement]}>
      <Animated.View
        style={[
          styles.block,
          { backgroundColor: color.solid, boxShadow: `0px 8px 0px ${color.edge}, 0px 14px 18px rgba(0, 0, 0, 0.22)` },
          block,
        ]}
      >
        <Icon color="#ffffff" size={18} />
        <MText className="flex-1 font-bold text-white" numberOfLines={1}>{item.label}</MText>
      </Animated.View>
      <Animated.View style={[styles.ball, ball]}>
        <Svg height={BALL_SIZE} viewBox="0 0 46 46" width={BALL_SIZE}>
          <Path d="M8 12L17 4l9 3 10-2 5 12-2 9 3 8-11 8-9-2-9 3-8-9 1-9z" fill={color.solid} />
          <Path
            d="M17 4l3 14-12-6M20 18l16-13M20 18l-9 7M20 18l12 6 9-7M32 24l-1 18M32 24l-20 10M22 40l-3-11"
            fill="none"
            stroke={color.edge}
            strokeWidth={1.6}
          />
        </Svg>
      </Animated.View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  placement: { position: "absolute", left: 0, top: 0, height: BLOCK_HEIGHT, alignItems: "center", justifyContent: "center" },
  block: {
    ...StyleSheet.absoluteFill,
    flexDirection: "row",
    alignItems: "center",
    gap: 11,
    paddingHorizontal: 16,
    borderRadius: 15,
  },
  ball: { width: BALL_SIZE, height: BALL_SIZE },
})
