import { useState } from "react"
import { View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { addDays, formatDueDate } from "@/lib/planner/dates"
import { getDueTodos, getPlannerList, type PlannerEntry } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"
import { useToday } from "@/lib/planner/useToday"
import type { PlannerView } from "@/lib/planner/view"

import { PlannerComposer } from "./PlannerComposer"
import { PlannerRow } from "./PlannerRow"

type ListView = Exclude<PlannerView, "stats">

type PlannerListProps = {
  items: PlannerEntry[]
  view: ListView
  saving: boolean
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

type Section = { title?: string; items: PlannerEntry[]; hideDueDate?: boolean }

const emptyTexts: Record<ListView, string> = {
  today: "Nothing due today.",
  upcoming: "Nothing coming up.",
  todo: "No open to-dos.",
  goal: "No open goals.",
}

const NEW_ITEM = "new"

export function PlannerList({ items, view, saving, onChange }: PlannerListProps) {
  const today = useToday()
  const [showCompleted, setShowCompleted] = useState(false)
  /** Only one form is open at a time: an item's, or the one for a new item. */
  const [editingId, setEditingId] = useState<string>()
  const type = view === "goal" ? "goal" : "todo"
  const sections = getSections(items, view, today)
  const completed = view === "todo" || view === "goal" ? getPlannerList(items, view).completed : []

  function renderItem(item: PlannerEntry, hideDueDate?: boolean) {
    return (
      <PlannerRow
        key={item.id}
        item={item}
        today={today}
        hideDueDate={hideDueDate}
        disabled={saving}
        editing={editingId === item.id}
        onEdit={() => setEditingId(item.id)}
        onCancel={() => setEditingId(undefined)}
        onChange={onChange}
      />
    )
  }

  return (
    <View className="gap-5">
      {sections.length === 0 && <MText className="py-2 text-muted-foreground">{emptyTexts[view]}</MText>}
      {sections.map((section, index) => (
        <View key={section.title ?? index}>
          {section.title && (
            <MText accessibilityRole="header" className="border-b border-border pb-2 text-sm font-semibold">
              {section.title}
            </MText>
          )}
          {section.items.map(item => renderItem(item, section.hideDueDate))}
        </View>
      ))}
      <PlannerComposer
        type={type}
        today={today}
        defaultDueDate={view === "today" ? today : view === "upcoming" ? addDays(today, 1) : undefined}
        disabled={saving}
        open={editingId === NEW_ITEM}
        onOpen={() => setEditingId(NEW_ITEM)}
        onClose={() => setEditingId(undefined)}
        onChange={onChange}
      />
      {completed.length > 0 && (
        <View>
          <Button
            variant="ghost"
            className="justify-start px-0"
            accessibilityState={{ expanded: showCompleted }}
            onPress={() => setShowCompleted(value => !value)}
          >
            <MText className="text-sm font-semibold text-muted-foreground">
              {type === "goal" ? "Achieved" : "Completed"} ({completed.length})
            </MText>
          </Button>
          {showCompleted && completed.map(item => renderItem(item))}
        </View>
      )}
    </View>
  )
}

function getSections(items: PlannerEntry[], view: ListView, today: string): Section[] {
  if (view === "todo" || view === "goal") {
    const { open } = getPlannerList(items, view)
    return open.length ? [{ items: open }] : []
  }

  const due = getDueTodos(items, today)
  if (view === "today") {
    return [
      { title: "Overdue", items: due.overdue },
      // Without overdue items the page title says enough.
      { title: due.overdue.length ? "Today" : undefined, items: due.today, hideDueDate: true },
    ].filter(section => section.items.length > 0)
  }

  const days = new Map<string, PlannerEntry[]>()
  for (const item of due.upcoming) {
    days.set(item.dueDate, [...(days.get(item.dueDate) ?? []), item])
  }
  return [...days].map(([day, dayItems]) => ({
    title: formatDueDate(day, today),
    items: dayItems,
    hideDueDate: true,
  }))
}
