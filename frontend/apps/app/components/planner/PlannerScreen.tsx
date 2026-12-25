import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { Menu } from "lucide-react-native"
import { useState } from "react"
import { ActivityIndicator, Pressable, ScrollView, View } from "react-native"

import { useAppDrawer } from "@/components/navigation/AppDrawer"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { SafeAreaView } from "@/components/ui/SafeAreaView"
import type { PlannerItem } from "@/lib/planner/items"
import { listPlannerItems, savePlannerChange } from "@/lib/planner/storage"

import { PlannerList } from "./PlannerList"
import { PlannerStats } from "./PlannerStats"

const views = [
  { id: "todo", title: "To-dos" },
  { id: "goal", title: "Goals" },
  { id: "stats", title: "Stats" },
] as const
const itemsKey = ["planner-items"] as const

export function PlannerScreen() {
  const { openDrawer } = useAppDrawer()
  const [view, setView] = useState<(typeof views)[number]["id"]>("todo")
  const queryClient = useQueryClient()
  const items = useQuery({ queryKey: itemsKey, queryFn: listPlannerItems, networkMode: "always" })
  const change = useMutation({
    mutationFn: savePlannerChange,
    networkMode: "always",
    scope: { id: "planner-items" },
    onMutate: () => queryClient.cancelQueries({ queryKey: itemsKey }),
    onSuccess: saved => {
      queryClient.setQueryData<PlannerItem[]>(itemsKey, current => [
        ...(current ?? []).filter(item => item.id !== saved.id),
        saved,
      ])
    },
  })

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="h-14 flex-row items-center border-b border-border px-4">
        <Pressable
          accessibilityLabel="Open navigation"
          accessibilityRole="button"
          className="mr-3 h-10 w-10 items-center justify-center rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={openDrawer}
        >
          <Menu size={24} color="#a1a1aa" />
        </Pressable>
        <MText accessibilityRole="header" className="text-lg font-semibold">Planner</MText>
      </View>
      <View accessibilityRole="tablist" className="flex-row border-b border-border px-4">
        {views.map(tab => (
          <Pressable
            key={tab.id}
            accessibilityRole="tab"
            accessibilityState={{ selected: view === tab.id }}
            className={`min-h-12 flex-1 items-center justify-center border-b-2 px-2 web:cursor-pointer ${view === tab.id ? "border-primary" : "border-transparent hover:bg-accent"}`}
            onPress={() => setView(tab.id)}
          >
            <MText className={view === tab.id ? "font-semibold" : "text-muted-foreground"}>{tab.title}</MText>
          </Pressable>
        ))}
      </View>
      <ScrollView className="flex-1" keyboardShouldPersistTaps="handled">
        <View className="w-full max-w-3xl self-center px-4 py-6">
          {items.isPending && <ActivityIndicator accessibilityLabel="Loading planner" />}
          {items.isError && (
            <View className="items-start gap-2">
              <MText accessibilityLiveRegion="polite">Couldn’t load your planner.</MText>
              <Button variant="outline" onPress={() => void items.refetch()}><MText>Retry</MText></Button>
            </View>
          )}
          {change.isError && (
            <MText accessibilityLiveRegion="polite" className="mb-4 text-destructive">
              Couldn’t save your change. Try again.
            </MText>
          )}
          {items.data && (
            view === "stats"
              ? <PlannerStats items={items.data} />
              : <PlannerList
                  key={view}
                  items={items.data}
                  type={view}
                  saving={change.isPending}
                  onChange={change.mutate}
                />
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
