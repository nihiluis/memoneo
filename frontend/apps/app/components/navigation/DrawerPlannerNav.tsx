import { useGlobalSearchParams } from "expo-router"
import { CalendarCheck, CalendarDays, ChartNoAxesColumn, ListTodo, Target } from "lucide-react-native"
import { Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { countOpenItems } from "@/lib/planner/items"
import { usePlannerItemsQuery } from "@/lib/planner/query"
import { useOpenPlannerView } from "@/lib/planner/useOpenPlannerView"
import { useToday } from "@/lib/planner/useToday"
import { parsePlannerView, plannerViews } from "@/lib/planner/view"

import { useAppDrawer } from "./appDrawerContext"

const icons = { today: CalendarCheck, upcoming: CalendarDays, todo: ListTodo, goal: Target, stats: ChartNoAxesColumn }

export function DrawerPlannerNav() {
  const { closeDrawer } = useAppDrawer()
  const params = useGlobalSearchParams<{ view?: string | string[] }>()
  const { data: items } = usePlannerItemsQuery()
  const currentView = parsePlannerView(params.view)
  const today = useToday()
  const openView = useOpenPlannerView(currentView)

  return (
    <View className="gap-1 self-stretch rounded-[15px] bg-background p-1">
      {plannerViews.map(({ id, title }) => {
        const Icon = icons[id]
        const selected = currentView === id
        const count = items && countOpenItems(items, id, today)
        return (
          <Pressable
            key={id}
            accessibilityLabel={count === undefined ? title : `${title}, ${count} open`}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            aria-current={selected ? "page" : undefined}
            className={`min-h-11 flex-row items-center gap-3 rounded-[11px] px-3 web:cursor-pointer ${selected ? "bg-accent" : "hover:bg-accent focus:bg-accent active:bg-accent"}`}
            onPress={() => {
              closeDrawer()
              openView(id)
            }}
          >
            <Icon size={20} color="#a1a1aa" />
            <MText className={`flex-1 ${selected ? "font-semibold" : ""}`}>{title}</MText>
            {count !== undefined && (
              <MText className="text-sm text-muted-foreground">{count}</MText>
            )}
          </Pressable>
        )
      })}
    </View>
  )
}
