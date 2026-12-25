import { View } from "react-native"

import { Accordion } from "@/components/reusables/Accordion"
import { MText } from "@/components/reusables/MText"
import { formatCompletionDate } from "@/lib/planner/dates"
import { getPlannerStats, type PlannerItem } from "@/lib/planner/items"
import { useToday } from "@/lib/planner/useToday"

const monthName = new Intl.DateTimeFormat(undefined, { month: "long" })

export function PlannerStats({ items }: { items: PlannerItem[] }) {
  const year = new Date().getFullYear()
  const { goals, todos, months } = getPlannerStats(items, year)
  const today = useToday()

  return (
    <View className="gap-5">
      <View className="gap-1 rounded-xl border border-border bg-muted px-4 py-5">
        <MText accessibilityRole="header" className="text-2xl font-semibold">
          You reached {goals} {goals === 1 ? "goal" : "goals"} this year
        </MText>
        <MText className="text-muted-foreground">
          You completed {todos} {todos === 1 ? "todo" : "todos"} this year
        </MText>
      </View>
      <View className="gap-2">
        <MText accessibilityRole="header" className="font-semibold">Monthly breakdown · {year}</MText>
        {goals + todos === 0 && (
          <MText className="text-muted-foreground">Completed items will appear here.</MText>
        )}
        {months.map((entries, month) => {
          if (!entries.length) return null
          const label = monthName.format(new Date(year, month, 1))
          return (
            <Accordion
              key={month}
              title={label}
              detail={String(entries.length)}
              accessibilityLabel={`${label}, ${entries.length} completed`}
              className="rounded-lg border border-border"
            >
              {entries.map(item => (
                <View key={item.id} className="gap-1 border-t border-border px-4 py-2">
                  <MText>{item.title}</MText>
                  <MText className="text-sm text-muted-foreground">
                    {item.type === "goal" ? "Goal achieved" : "Todo completed"} {formatCompletionDate(item.completedAt, today)}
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
