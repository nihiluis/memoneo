import { CalendarDays, CircleCheck } from "lucide-react-native"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { formatCompletionDate, formatDueDate } from "@/lib/planner/dates"
import type { PlannerConflict, PlannerEntry } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"
import { cn } from "@/lib/reusables/utils"

import { PlannerCheckbox } from "./PlannerCheckbox"
import { PlannerItemEditor } from "./PlannerItemEditor"

type RowProps = {
  item: PlannerEntry
  today: string
  /** Hides the date under a heading that already names it. */
  hideDueDate?: boolean
  disabled: boolean
  editing: boolean
  /** Shown at the end of the row. */
  menu?: ReactNode
  onEdit: () => void
  onCancel: () => void
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

export function PlannerRow({ item, today, hideDueDate, editing, menu, disabled, onEdit, onCancel, onChange }: RowProps) {
  if (editing) {
    return <PlannerItemEditor item={item} today={today} disabled={disabled} onCancel={onCancel} onChange={onChange} />
  }

  const completed = item.completedAt !== null
  const action = completed ? "Reopen" : item.type === "goal" ? "Mark achieved" : "Complete"

  const dueDate = item.type === "todo" ? item.dueDate : undefined

  return (
    <View className="border-b border-border py-1">
      <View className="flex-row items-start gap-1">
        <PlannerCheckbox
          label={`${action} ${item.title}`}
          checked={completed}
          disabled={disabled}
          onPress={() => onChange({ action: completed ? "reopen" : "complete", item })}
        />
        <Pressable
          accessibilityLabel={`Edit ${item.title}`}
          accessibilityRole="button"
          className="min-h-10 flex-1 justify-center rounded-md px-2 py-2 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          disabled={disabled}
          onPress={onEdit}
        >
          <MText className={cn("web:select-none", completed && "text-muted-foreground line-through")}>{item.title}</MText>
          {item.description && (
            <MText className="text-sm text-muted-foreground web:select-none" numberOfLines={2}>{item.description}</MText>
          )}
          {dueDate && !hideDueDate && <DueDate day={dueDate} today={today} overdue={!completed && dueDate < today} />}
          {item.completedAt !== null && (
            <View className="mt-0.5 flex-row items-center gap-1">
              <CircleCheck size={14} color="#71717a" />
              <MText className="text-sm text-muted-foreground">
                {item.type === "goal" ? "Achieved" : "Completed"} {formatCompletionDate(item.completedAt, today)}
              </MText>
            </View>
          )}
        </Pressable>
        {menu}
      </View>
      {item.conflict && (
        <ItemConflict item={item} today={today} conflict={item.conflict} disabled={disabled} onChange={onChange} />
      )}
    </View>
  )
}

function DueDate({ day, today, overdue }: { day: string; today: string; overdue: boolean }) {
  return (
    <View className="mt-0.5 flex-row items-center gap-1">
      <CalendarDays size={14} color={overdue ? "#ef4444" : "#71717a"} />
      <MText className={`text-sm ${overdue ? "text-red-500" : "text-muted-foreground"}`}>
        {formatDueDate(day, today)}
      </MText>
    </View>
  )
}

function ItemConflict({ item, today, conflict, disabled, onChange }: Pick<RowProps, "item" | "today" | "disabled" | "onChange"> & {
  conflict: PlannerConflict
}) {
  return (
    <View className="mb-2 ml-11 gap-2 rounded-md border border-border px-3 py-3">
      <MText className="text-sm font-semibold">Edited on two devices</MText>
      <MText className="text-sm text-muted-foreground">
        Shown above is the synced version. This device had:
      </MText>
      {describeConflict(conflict, today).map(line => <MText key={line} className="text-sm">{line}</MText>)}
      <View className="flex-row flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={`Keep synced version of ${item.title}`}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", item, use: "current" })}
        >
          <MText className="text-sm">Keep synced version</MText>
        </Button>
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={`Use this device’s version of ${item.title}`}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", item, use: "other" })}
        >
          <MText className="text-sm">Use this device’s</MText>
        </Button>
      </View>
    </View>
  )
}

function describeConflict({ title, description, dueDate, completedAt }: PlannerConflict, today: string) {
  const lines: string[] = []
  if (title !== undefined) lines.push(`Title: ${title}`)
  if (description !== undefined) lines.push(`Description: ${description ?? "none"}`)
  if (dueDate !== undefined) lines.push(`Due: ${dueDate ? formatDueDate(dueDate, today) : "no date"}`)
  if (completedAt !== undefined) lines.push(completedAt ? "Completed" : "Not completed")
  return lines
}
