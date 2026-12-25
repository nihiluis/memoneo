import { useMemo } from "react"
import { View } from "react-native"

import { Accordion } from "@/components/reusables/Accordion"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { formatCompletionDate } from "@/lib/planner/dates"
import { getPlannerStats, type PlannerItem } from "@/lib/planner/items"
import { useToday } from "@/lib/planner/useToday"

export function PlannerStats({ items }: { items: PlannerItem[] }) {
  const { t, intlLocale } = useI18n()
  const monthName = useMemo(() => new Intl.DateTimeFormat(intlLocale, { month: "long" }), [intlLocale])
  const year = new Date().getFullYear()
  const { goals, todos, months } = getPlannerStats(items, year)
  const today = useToday()

  return (
    <View className="gap-5">
      <View className="gap-1 rounded-xl border border-border bg-muted px-4 py-5">
        <MText accessibilityRole="header" className="text-2xl font-semibold">
          {t(goals === 1 ? "planner.statsGoals.one" : "planner.statsGoals.other", { count: goals })}
        </MText>
        <MText className="text-muted-foreground">
          {t(todos === 1 ? "planner.statsTodos.one" : "planner.statsTodos.other", { count: todos })}
        </MText>
      </View>
      <View className="gap-2">
        <MText accessibilityRole="header" className="font-semibold">
          {t("planner.monthlyBreakdown", { year })}
        </MText>
        {goals + todos === 0 && (
          <MText className="text-muted-foreground">{t("planner.statsEmpty")}</MText>
        )}
        {months.map((entries, month) => {
          if (!entries.length) return null
          const label = monthName.format(new Date(year, month, 1))
          return (
            <Accordion
              key={month}
              title={label}
              detail={String(entries.length)}
              accessibilityLabel={t("planner.statsMonthCompleted", { month: label, count: entries.length })}
              className="rounded-lg border border-border"
            >
              {entries.map(item => (
                <View key={item.id} className="gap-1 border-t border-border px-4 py-2">
                  <MText>{item.title}</MText>
                  <MText className="text-sm text-muted-foreground">
                    {item.type === "goal"
                      ? t("planner.goalAchievedAt", { date: formatCompletionDate(item.completedAt, today, intlLocale) })
                      : t("planner.todoCompletedAt", { date: formatCompletionDate(item.completedAt, today, intlLocale) })}
                  </MText>
                </View>
              ))}
            </Accordion>
          )
        })}
      </View>
    </View>
  )
}
