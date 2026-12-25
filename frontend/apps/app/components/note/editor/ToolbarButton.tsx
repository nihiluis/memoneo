import type React from "react"
import { Pressable } from "react-native"

import type { PaletteName } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

type ToolbarButtonProps = {
  accessibilityLabel: string
  active?: boolean
  /** Color of the raised button while active. */
  color: PaletteName
  children: React.ReactNode
  disabled?: boolean
  onPress: () => void
}

export function ToolbarButton({
  accessibilityLabel,
  active,
  color,
  children,
  disabled,
  onPress,
}: ToolbarButtonProps) {
  const { solid, edge } = usePalette()[color]

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel}
      accessibilityRole="button"
      accessibilityState={{ selected: !!active, disabled: !!disabled }}
      className={[
        "h-10 w-10 items-center justify-center rounded-xl web:cursor-pointer",
        !active && "hover:bg-zinc-500/10 focus:bg-zinc-500/10 active:bg-zinc-500/20",
      ].filter(Boolean).join(" ")}
      disabled={disabled}
      onPress={onPress}
      style={
        active
          ? { backgroundColor: solid, boxShadow: `0px 3px 0px ${edge}`, transform: [{ translateY: -3 }] }
          : undefined
      }>
      {children}
    </Pressable>
  )
}
