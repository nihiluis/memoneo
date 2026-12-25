import { X } from "lucide-react-native"
import { Pressable, StyleSheet, View } from "react-native"
import Animated, { ZoomIn } from "react-native-reanimated"

import { dayTarget } from "@/components/drag/dragState"
import { LandingBounce } from "@/components/drag/LandingBounce"
import { useDropArea } from "@/components/drag/useDropArea"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { getPlannerList, type Todo } from "@/lib/planner/items"
import { getDropDays } from "@/lib/planner/lineTodo"
import { usePlannerItemsQuery } from "@/lib/planner/query"
import { useToday } from "@/lib/planner/useToday"
import type { PaletteName } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"

import { MARKDOWN_TOOLBAR_GAP } from "./editorInsets"
import { ToolbarButton } from "./ToolbarButton"

type DaySlotsProps = {
  color: PaletteName
  /** Set when a day is chosen by pressing instead of dropping. */
  onCancel?: () => void
  onChoose: (day: string) => void
}

/** Days to plan a line for, in the place of the toolbar. */
export function DaySlots({ color, onCancel, onChoose }: DaySlotsProps) {
  const { t } = useI18n()
  const today = useToday()
  const { data: items = [] } = usePlannerItemsQuery()
  const todos = getPlannerList(items, "todo").open as Todo[]

  return (
    <View className="absolute inset-x-0 z-10 items-center px-3" pointerEvents="box-none" style={styles.position}>
      <Animated.View
        className="max-w-full flex-row items-center gap-2 rounded-[20px] border border-border bg-background p-2.5"
        entering={ZoomIn.springify().mass(1).stiffness(320).damping(17)}
        style={styles.bar}
      >
        {getDropDays(today).map(({ day, title }) => (
          <DaySlot
            key={day}
            color={color}
            count={todos.filter(todo => todo.dueDate === day).length}
            day={day}
            onPress={() => onChoose(day)}
            title={title}
          />
        ))}
        {onCancel && (
          <ToolbarButton accessibilityLabel={t("editor.cancelPlanning")} color={color} onPress={onCancel}>
            <X color="#8b8b97" size={18} />
          </ToolbarButton>
        )}
      </Animated.View>
    </View>
  )
}

type DaySlotProps = { color: PaletteName; count: number; day: string; onPress: () => void; title: string }

function DaySlot({ color, count, day, onPress, title }: DaySlotProps) {
  const { t } = useI18n()
  const { ref, isHovered, landedAt } = useDropArea(dayTarget(day), "line")
  const { solid, tint, text } = usePalette()[color]
  return (
    <View ref={ref} className="shrink">
      <LandingBounce landedAt={landedAt}>
        <Pressable
          accessibilityRole="button"
          className="h-14 w-28 max-w-full items-center justify-center rounded-[14px] border-2 border-dashed border-muted-foreground/40 hover:bg-zinc-500/10 focus:bg-zinc-500/10 web:cursor-pointer"
          onPress={onPress}
          style={isHovered ? { backgroundColor: tint, borderColor: solid, transform: [{ scale: 1.06 }] } : undefined}
        >
          <MText className="text-sm font-bold" numberOfLines={1} style={isHovered ? { color: text } : undefined}>
            {title}
          </MText>
          <MText className="text-xs text-muted-foreground">
            {count ? t("editor.slotCount", { count }) : t("editor.slotFree")}
          </MText>
        </Pressable>
      </LandingBounce>
    </View>
  )
}

const styles = StyleSheet.create({
  position: { bottom: MARKDOWN_TOOLBAR_GAP },
  bar: { boxShadow: "0px 10px 30px rgba(0, 0, 0, 0.13)" },
})
