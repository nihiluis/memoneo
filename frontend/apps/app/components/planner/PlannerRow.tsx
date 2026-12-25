import { CalendarDays, CircleCheck } from "lucide-react-native"
import type { ReactNode } from "react"
import { Pressable, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { formatCompletionDate, formatDueDate } from "@/lib/planner/dates"
import type { PlannerConflict, PlannerEntry } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"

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
  const { t, intlLocale } = useI18n()
  if (editing) {
    return <PlannerItemEditor item={item} today={today} disabled={disabled} onCancel={onCancel} onChange={onChange} />
  }

  const completed = item.completedAt !== null
  const checkboxLabel = completed
    ? t("planner.reopenItem", { title: item.title })
    : item.type === "goal"
      ? t("planner.markAchievedItem", { title: item.title })
      : t("planner.completeItem", { title: item.title })

  const dueDate = item.type === "todo" ? item.dueDate : undefined

  return (
    <View className="border-b border-border py-1">
      <View className="flex-row items-start gap-1">
        <PlannerCheckbox
          label={checkboxLabel}
          checked={completed}
          disabled={disabled}
          onPress={() => onChange({ action: completed ? "reopen" : "complete", item })}
        />
        <Pressable
          accessibilityLabel={t("planner.editItem", { title: item.title })}
          accessibilityRole="button"
          className="min-h-10 flex-1 justify-center rounded-md px-2 py-2 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          disabled={disabled}
          onPress={onEdit}
        >
          <MText className={completed ? "text-muted-foreground line-through" : ""}>{item.title}</MText>
          {item.description && (
            <MText className="text-sm text-muted-foreground" numberOfLines={2}>{item.description}</MText>
          )}
          {dueDate && !hideDueDate && <DueDate day={dueDate} today={today} overdue={!completed && dueDate < today} />}
          {item.completedAt !== null && (
            <View className="mt-0.5 flex-row items-center gap-1">
              <CircleCheck size={14} color="#71717a" />
              <MText className="text-sm text-muted-foreground">
                {item.type === "goal"
                  ? t("planner.achievedAt", { date: formatCompletionDate(item.completedAt, today, intlLocale) })
                  : t("planner.completedAt", { date: formatCompletionDate(item.completedAt, today, intlLocale) })}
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
  const { intlLocale } = useI18n()
  return (
    <View className="mt-0.5 flex-row items-center gap-1">
      <CalendarDays size={14} color={overdue ? "#ef4444" : "#71717a"} />
      <MText className={`text-sm ${overdue ? "text-red-500" : "text-muted-foreground"}`}>
        {formatDueDate(day, today, intlLocale)}
      </MText>
    </View>
  )
}

function ItemConflict({ item, today, conflict, disabled, onChange }: Pick<RowProps, "item" | "today" | "disabled" | "onChange"> & {
  conflict: PlannerConflict
}) {
  const { t, intlLocale } = useI18n()
  const lines: string[] = []
  if (conflict.title !== undefined) lines.push(t("planner.conflictFieldTitle", { value: conflict.title }))
  if (conflict.description !== undefined) {
    lines.push(t("planner.conflictFieldDescription", { value: conflict.description ?? t("planner.conflictNone") }))
  }
  if (conflict.dueDate !== undefined) {
    lines.push(
      t("planner.conflictFieldDue", {
        value: conflict.dueDate ? formatDueDate(conflict.dueDate, today, intlLocale) : t("planner.conflictNoDate"),
      })
    )
  }
  if (conflict.completedAt !== undefined) {
    lines.push(conflict.completedAt ? t("planner.conflictCompleted") : t("planner.conflictNotCompleted"))
  }

  return (
    <View className="mb-2 ml-11 gap-2 rounded-md border border-border px-3 py-3">
      <MText className="text-sm font-semibold">{t("planner.conflictTitle")}</MText>
      <MText className="text-sm text-muted-foreground">
        {t("planner.conflictBody")}
      </MText>
      {lines.map(line => <MText key={line} className="text-sm">{line}</MText>)}
      <View className="flex-row flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={t("planner.keepSyncedVersionOf", { title: item.title })}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", item, use: "current" })}
        >
          <MText className="text-sm">{t("planner.keepSyncedVersion")}</MText>
        </Button>
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={t("planner.useThisDeviceOf", { title: item.title })}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", item, use: "other" })}
        >
          <MText className="text-sm">{t("planner.useThisDevice")}</MText>
        </Button>
      </View>
    </View>
  )
}
