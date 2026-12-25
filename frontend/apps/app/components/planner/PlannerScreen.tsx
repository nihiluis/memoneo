import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useLocalSearchParams } from "expo-router"
import { Menu } from "lucide-react-native"
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native"

import { useAppDrawer } from "@/components/navigation/AppDrawer"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { SyncStatus } from "@/components/sync/SyncStatus"
import { SafeAreaView } from "@/components/ui/SafeAreaView"
import { useI18n } from "@/lib/i18n"
import { PLANNER_ITEMS_QUERY_KEY, PLANNER_SYNC_QUERY_KEY, usePlannerItemsQuery } from "@/lib/planner/query"
import { savePlannerChange } from "@/lib/planner/storage"
import { useOpenPlannerView } from "@/lib/planner/useOpenPlannerView"
import { parsePlannerView, plannerViews } from "@/lib/planner/view"

import { GoalList } from "./GoalList"
import { GoalViewMenu } from "./GoalViewMenu"
import { PlannerStats } from "./PlannerStats"
import { TodoList } from "./TodoList"

export function PlannerScreen() {
  const { t } = useI18n()
  const { openDrawer, permanent } = useAppDrawer()
  const params = useLocalSearchParams<{ view?: string | string[] }>()
  const view = parsePlannerView(params.view)
  const openView = useOpenPlannerView(view)
  const queryClient = useQueryClient()
  const items = usePlannerItemsQuery()
  const change = useMutation({
    mutationFn: savePlannerChange,
    networkMode: "always",
    scope: { id: "planner-items" },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: PLANNER_SYNC_QUERY_KEY })
      return queryClient.invalidateQueries({ queryKey: PLANNER_ITEMS_QUERY_KEY })
    },
  })

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="h-14 flex-row items-center border-b border-border px-4">
        <Pressable
          accessibilityLabel={t("common.openNavigation")}
          accessibilityRole="button"
          className="mr-3 h-10 w-10 items-center justify-center rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={openDrawer}
        >
          <Menu size={24} color="#a1a1aa" />
        </Pressable>
        <MText accessibilityRole="header" className="flex-1 text-lg font-semibold">
          {permanent
            ? t(plannerViews.find(({ id }) => id === view)?.titleKey ?? "planner.title")
            : t("planner.title")}
        </MText>
        {view === "goal" && <GoalViewMenu />}
        {!permanent && <SyncStatus compact />}
      </View>
      {!permanent && (
        <View accessibilityRole="tablist" className="flex-row border-b border-border px-4">
          {plannerViews.map(tab => (
            <Pressable
              key={tab.id}
              accessibilityRole="tab"
              accessibilityState={{ selected: view === tab.id }}
              className={`min-h-12 grow items-center justify-center border-b-2 px-2 web:cursor-pointer ${view === tab.id ? "border-primary" : "border-transparent hover:bg-accent"}`}
              onPress={() => openView(tab.id)}
            >
              <MText className={view === tab.id ? "text-sm font-semibold" : "text-sm text-muted-foreground"}>{t(tab.titleKey)}</MText>
            </Pressable>
          ))}
        </View>
      )}
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-3xl px-4 py-6">
          {items.isPending && <ActivityIndicator accessibilityLabel={t("planner.loading")} />}
          {items.isError && (
            <View className="items-start gap-2">
              <MText accessibilityLiveRegion="polite">{t("planner.loadError")}</MText>
              <Button variant="outline" onPress={() => void items.refetch()}><MText>{t("common.retry")}</MText></Button>
            </View>
          )}
          {change.isError && (
            <MText accessibilityLiveRegion="polite" className="mb-4 text-destructive">
              {t("planner.saveError")}
            </MText>
          )}
          {items.data && (
            view === "stats"
              ? <PlannerStats items={items.data} />
              : view === "goal"
                ? <GoalList
                    items={items.data}
                    saving={change.isPending}
                    onChange={change.mutate}
                    // A failure is shown above the list.
                    onMove={placements => change.mutateAsync({ action: "move", placements }).catch(() => {})}
                  />
                : <TodoList items={items.data} saving={change.isPending} onChange={change.mutate} />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
