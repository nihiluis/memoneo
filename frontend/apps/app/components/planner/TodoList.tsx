import { useState } from "react"
import { View } from "react-native"

import { Accordion } from "@/components/reusables/Accordion"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { getDueTodos, getPlannerList, type PlannerEntry } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"
import { useToday } from "@/lib/planner/useToday"

import { PlannerComposer } from "./PlannerComposer"
import { PlannerRow } from "./PlannerRow"

export type PlannerListProps = {
  items: PlannerEntry[]
  saving: boolean
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

const NEW_ITEM = "new"

export function TodoList({ items, saving, onChange }: PlannerListProps) {
  const { t } = useI18n()
  const today = useToday()
  /** Only one form is open at a time: an item's, or the one for a new item. */
  const [editingId, setEditingId] = useState<string>()
  const due = getDueTodos(items, today)
  const { completed } = getPlannerList(items, "todo")
  const sections: { title: string; items: PlannerEntry[]; hideDueDate?: boolean }[] = [
    { title: t("planner.overdue"), items: due.overdue },
    { title: t("planner.today"), items: due.today, hideDueDate: true },
    { title: t("planner.upcoming"), items: due.upcoming },
    { title: t("planner.noDate"), items: due.undated },
  ].filter(section => section.items.length > 0)
  const onlyUndated = sections.length === 1 && due.undated.length > 0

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
      {sections.length === 0 && <MText className="px-2 py-2 text-muted-foreground">{t("planner.noOpenTodos")}</MText>}
      {sections.map(section => (
        <View key={section.title}>
          {!onlyUndated && (
            <MText accessibilityRole="header" className="border-b border-border px-2 pb-2 text-sm font-semibold">
              {section.title}
            </MText>
          )}
          {section.items.map(item => renderItem(item, section.hideDueDate))}
        </View>
      ))}
      <PlannerComposer
        type="todo"
        today={today}
        disabled={saving}
        open={editingId === NEW_ITEM}
        onOpen={() => setEditingId(NEW_ITEM)}
        onClose={() => setEditingId(undefined)}
        onChange={onChange}
      />
      {completed.length > 0 && (
        <Accordion title={t("planner.completedCount", { count: completed.length })} titleClassName="text-sm font-semibold text-muted-foreground">
          {completed.map(item => renderItem(item))}
        </Accordion>
      )}
    </View>
  )
}
