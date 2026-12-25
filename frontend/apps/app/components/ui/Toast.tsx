import { atom, useAtom } from "jotai"
import { useEffect } from "react"
import { Pressable, View } from "react-native"
import Animated, { FadeInDown, FadeOutDown } from "react-native-reanimated"

import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

export type Toast = { message: string; undo?: () => void | Promise<void> }

export const toastAtom = atom<Toast | null>(null)

const VISIBLE_MS = 6000

export function ToastHost() {
  const [toast, setToast] = useAtom(toastAtom)
  const { t } = useI18n()

  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(null), VISIBLE_MS)
    return () => clearTimeout(timer)
  }, [setToast, toast])

  if (!toast) return null
  const { message, undo } = toast
  return (
    <View className="absolute inset-x-0 bottom-28 items-center px-4" pointerEvents="box-none">
      <Animated.View
        accessibilityLiveRegion="polite"
        className="max-w-full flex-row items-center gap-3 rounded-xl bg-foreground py-1 pl-4 pr-2"
        entering={FadeInDown.springify().mass(1).stiffness(320).damping(18)}
        exiting={FadeOutDown.duration(150)}
      >
        <MText className="shrink py-2 text-sm font-semibold text-background" numberOfLines={2}>
          {message}
        </MText>
        {undo && (
          <Pressable
            accessibilityRole="button"
            className="min-h-10 justify-center rounded-lg px-3 web:cursor-pointer"
            onPress={() => {
              setToast(null)
              void undo()
            }}
          >
            <MText className="text-sm font-bold text-background underline">{t("common.undo")}</MText>
          </Pressable>
        )}
      </Animated.View>
    </View>
  )
}
