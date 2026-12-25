import { useState } from "react"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import type { PlannerEntry } from "@/lib/planner/items"
import type { ItemDraft, PlannerChange } from "@/lib/planner/storage"

import { PlannerItemForm } from "./PlannerItemForm"

type PlannerItemEditorProps = {
  item: PlannerEntry
  today: string
  disabled: boolean
  onCancel: () => void
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

export function PlannerItemEditor({ item, today, disabled, onCancel, onChange }: PlannerItemEditorProps) {
  const { t } = useI18n()
  // A sync can change the item while it is being edited.
  const [original] = useState(item)

  function save(draft: ItemDraft) {
    onChange({ action: "edit", original, draft }, { onSuccess: onCancel })
  }

  function confirmDelete() {
    Alert.alert(t("planner.deleteItemTitle", { title: item.title }), t("planner.deleteItemMessage"), [
      { text: t("common.cancel"), style: "cancel" },
      {
        text: t("common.delete"),
        style: "destructive",
        onPress: () => onChange({ action: "delete", item }, { onSuccess: onCancel }),
      },
    ])
  }

  return (
    <PlannerItemForm
      initial={original}
      today={today}
      submitLabel={t("common.save")}
      disabled={disabled}
      onSubmit={save}
      onCancel={onCancel}
      more={
        <Button
          size="sm"
          variant="ghost"
          accessibilityLabel={t("planner.deleteItemLabel", { title: item.title })}
          disabled={disabled}
          onPress={confirmDelete}
        >
          <MText className="text-sm text-destructive">{t("common.delete")}</MText>
        </Button>
      }
    />
  )
}
