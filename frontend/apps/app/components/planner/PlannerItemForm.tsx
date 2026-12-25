import { CalendarDays, Ellipsis } from "lucide-react-native"
import { useState, type ReactNode } from "react"
import { TextInput, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { formatDueDate } from "@/lib/planner/dates"
import type { ItemDraft } from "@/lib/planner/storage"

import { DueDatePicker } from "./DueDatePicker"

type PlannerItemFormProps = {
  initial: ItemDraft
  today: string
  submitLabel: string
  disabled: boolean
  onSubmit: (draft: ItemDraft) => void
  onCancel: () => void
  /** Rarely used actions, shown after pressing “More”. */
  more?: ReactNode
}

export function PlannerItemForm({
  initial, today, submitLabel, disabled, onSubmit, onCancel, more,
}: PlannerItemFormProps) {
  const { t, intlLocale } = useI18n()
  const [title, setTitle] = useState(initial.title)
  const [description, setDescription] = useState(initial.description ?? "")
  const [dueDate, setDueDate] = useState(initial.type === "todo" ? initial.dueDate : undefined)
  const [panel, setPanel] = useState<"date" | "more">()
  const submitDisabled = disabled || !title.trim()

  function submit() {
    if (submitDisabled) return
    onSubmit(
      initial.type === "todo"
        ? { type: "todo", title, description, dueDate }
        : { type: "goal", title, description }
    )
  }

  function cancelOnEscape(event: { nativeEvent: { key: string } }) {
    if (event.nativeEvent.key === "Escape") onCancel()
  }

  return (
    <View className="my-2 gap-2 rounded-xl border border-border px-3 py-3">
      <TextInput
        accessibilityLabel={t("planner.titleLabel")}
        autoFocus
        className="p-0 text-base font-medium text-foreground web:outline-none"
        placeholder={initial.type === "goal" ? t("planner.goalNamePlaceholder") : t("planner.todoNamePlaceholder")}
        placeholderTextColor="#71717a"
        returnKeyType="done"
        submitBehavior="submit"
        value={title}
        onChangeText={setTitle}
        onKeyPress={cancelOnEscape}
        onSubmitEditing={submit}
      />
      <TextInput
        accessibilityLabel={t("planner.descriptionLabel")}
        className="min-h-10 p-0 text-sm text-foreground web:resize-none web:outline-none"
        multiline
        placeholder={t("planner.descriptionPlaceholder")}
        placeholderTextColor="#71717a"
        textAlignVertical="top"
        value={description}
        onChangeText={setDescription}
        onKeyPress={cancelOnEscape}
      />
      <View className="flex-row flex-wrap items-center gap-2">
        {initial.type === "todo" && (
          <Button
            size="sm"
            variant="outline"
            accessibilityLabel={
              dueDate
                ? t("planner.dueDateWithValue", { date: formatDueDate(dueDate, today, intlLocale) })
                : t("planner.setDueDate")
            }
            accessibilityState={{ expanded: panel === "date" }}
            onPress={() => setPanel(panel === "date" ? undefined : "date")}
          >
            <CalendarDays size={16} color="#a1a1aa" />
            <MText className={`text-sm ${dueDate ? "" : "text-muted-foreground"}`}>
              {dueDate ? formatDueDate(dueDate, today, intlLocale) : t("planner.dueDate")}
            </MText>
          </Button>
        )}
        {more && (
          <Button
            isIconOnly
            variant="ghost"
            className="h-9"
            accessibilityLabel={t("common.more")}
            accessibilityState={{ expanded: panel === "more" }}
            onPress={() => setPanel(panel === "more" ? undefined : "more")}
          >
            <Ellipsis size={18} color="#a1a1aa" />
          </Button>
        )}
        <View className="ml-auto flex-row gap-2">
          <Button size="sm" variant="ghost" onPress={onCancel}>
            <MText className="text-sm">{t("common.cancel")}</MText>
          </Button>
          <Button size="sm" disabled={submitDisabled} onPress={submit}>
            <MText className="text-sm">{submitLabel}</MText>
          </Button>
        </View>
      </View>
      {panel === "date" && (
        <DueDatePicker
          value={dueDate}
          today={today}
          onChange={day => {
            setDueDate(day)
            setPanel(undefined)
          }}
        />
      )}
      {panel === "more" && (
        <View className="flex-row flex-wrap gap-2 border-t border-border pt-3">{more}</View>
      )}
    </View>
  )
}
