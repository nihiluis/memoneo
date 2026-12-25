import { ChevronLeft, ChevronRight } from "lucide-react-native"
import { useState } from "react"
import { Pressable, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { addDays, getMonthWeeks, getNextMonday, parseDay } from "@/lib/planner/dates"

type DueDatePickerProps = {
  value: string | undefined
  today: string
  onChange: (day: string | undefined) => void
}

export function DueDatePicker({ value, today, onChange }: DueDatePickerProps) {
  const { t, intlLocale } = useI18n()
  const [month, setMonth] = useState(() => {
    const date = parseDay(value ?? today)
    return new Date(date.getFullYear(), date.getMonth(), 1)
  })
  const weeks = getMonthWeeks(month.getFullYear(), month.getMonth())
  const shortcuts = [
    { label: t("planner.today"), day: today },
    { label: t("planner.tomorrow"), day: addDays(today, 1) },
    { label: t("planner.nextWeek"), day: getNextMonday(today) },
  ]

  function moveMonth(count: number) {
    setMonth(new Date(month.getFullYear(), month.getMonth() + count, 1))
  }

  return (
    <View className="gap-3 border-t border-border pt-3">
      <View className="flex-row flex-wrap gap-2">
        {shortcuts.map(({ label, day }) => (
          <Button key={label} size="sm" variant="outline" onPress={() => onChange(day)}>
            <MText className="text-sm">{label}</MText>
          </Button>
        ))}
        {value && (
          <Button size="sm" variant="ghost" onPress={() => onChange(undefined)}>
            <MText className="text-sm text-muted-foreground">{t("planner.noDate")}</MText>
          </Button>
        )}
      </View>
      <View className="w-full max-w-xs">
        <View className="flex-row items-center">
          <MText className="flex-1 pl-2 text-sm font-semibold">
            {month.toLocaleDateString(intlLocale, { month: "long", year: "numeric" })}
          </MText>
          <Button isIconOnly variant="ghost" className="h-10" accessibilityLabel={t("planner.previousMonth")} onPress={() => moveMonth(-1)}>
            <ChevronLeft size={18} color="#a1a1aa" />
          </Button>
          <Button isIconOnly variant="ghost" className="h-10" accessibilityLabel={t("planner.nextMonth")} onPress={() => moveMonth(1)}>
            <ChevronRight size={18} color="#a1a1aa" />
          </Button>
        </View>
        <View className="flex-row">
          {Array.from({ length: 7 }, (_, index) => (
            <MText key={index} className="flex-1 py-1 text-center text-xs text-muted-foreground">
              {/* January 1, 2024 was a Monday. */}
              {new Date(2024, 0, index + 1).toLocaleDateString(intlLocale, { weekday: "short" })}
            </MText>
          ))}
        </View>
        {weeks.map((week, index) => (
          <View key={index} className="flex-row">
            {week.map((day, weekday) => day
              ? <Day key={day} day={day} today={today} intlLocale={intlLocale} selected={day === value} onPress={() => onChange(day)} />
              : <View key={weekday} className="h-10 flex-1" />)}
          </View>
        ))}
      </View>
    </View>
  )
}

function Day({ day, today, intlLocale, selected, onPress }: {
  day: string
  today: string
  intlLocale: string | undefined
  selected: boolean
  onPress: () => void
}) {
  const date = parseDay(day)
  const textClass = selected
    ? "font-semibold text-primary-foreground"
    : day === today ? "font-semibold text-blue-500" : day < today ? "text-muted-foreground" : ""

  return (
    <View className="h-10 flex-1 items-center justify-center">
      <Pressable
        accessibilityLabel={date.toLocaleDateString(intlLocale, { dateStyle: "full" })}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        className={`h-9 w-9 items-center justify-center rounded-full web:cursor-pointer ${selected ? "bg-primary" : "hover:bg-accent focus:bg-accent active:bg-accent"}`}
        onPress={onPress}
      >
        <MText className={`text-sm ${textClass}`}>{date.getDate()}</MText>
      </Pressable>
    </View>
  )
}
