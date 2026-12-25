import type React from "react"
import { Pressable, type PressableProps, type ViewStyle } from "react-native"

import type { PaletteName } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

type ChunkButtonProps = Omit<PressableProps, "children" | "style"> & {
  children: React.ReactNode
  color: PaletteName
  depth?: number
  style?: ViewStyle
}

/** A raised, thick button for the one thing that is waiting for the user. Pressing pushes it flat. */
export function ChunkButton({ children, color, depth = 4, style, className, ...props }: ChunkButtonProps) {
  const { solid, edge } = usePalette()[color]
  return (
    <Pressable
      accessibilityRole="button"
      className={`flex-row items-center justify-center gap-1.5 rounded-[13px] web:cursor-pointer ${className ?? ""}`}
      style={({ pressed }) => [
        {
          backgroundColor: solid,
          boxShadow: `0px ${pressed ? 0 : depth}px 0px ${edge}`,
          transform: [{ translateY: pressed ? 0 : -depth }],
        },
        style,
      ]}
      {...props}
    >
      {children}
    </Pressable>
  )
}
