import type React from "react"
import { Pressable } from "react-native"

import { MText } from "@/components/reusables/MText"

type DrawerActionProps = {
  disabled?: boolean
  icon: React.ReactNode
  /** Uses the label only for screen readers. */
  iconOnly?: boolean
  label: string
  onPress?: () => void
  prominent?: boolean
}

export function DrawerAction({
  disabled = false,
  icon,
  iconOnly = false,
  label,
  onPress,
  prominent = false,
}: DrawerActionProps) {
  const isDisabled = disabled || !onPress

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      disabled={isDisabled}
      onPress={onPress}
      className={`h-11 flex-row items-center justify-center gap-1.5 rounded-[13px] bg-background ${
        iconOnly ? "w-11" : "flex-1 px-1.5"
      } ${
        isDisabled
          ? "opacity-50 web:cursor-not-allowed"
          : "hover:bg-accent focus:bg-accent active:scale-95 active:bg-accent web:cursor-pointer"
      }`}
    >
      {icon}
      {!iconOnly && (
        <MText
          className={prominent ? "text-[15px] font-semibold" : "shrink text-[13px] font-medium text-muted-foreground"}
          numberOfLines={1}
        >
          {label}
        </MText>
      )}
    </Pressable>
  )
}
