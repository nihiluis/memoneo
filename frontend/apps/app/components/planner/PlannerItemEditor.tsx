import { useState } from "react"

import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { Alert } from "@/lib/alert"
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
  // A sync can change the item while it is being edited.
  const [original] = useState(item)

  function save(draft: ItemDraft) {
    onChange({ action: "edit", original, draft }, { onSuccess: onCancel })
  }

  function confirmDelete() {
    Alert.alert(`Delete “${item.title}”?`, "This can’t be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => onChange({ action: "delete", item }, { onSuccess: onCancel }),
      },
    ])
  }

  return (
    <PlannerItemForm
      initial={original}
      today={today}
      submitLabel="Save"
      disabled={disabled}
      onSubmit={save}
      onCancel={onCancel}
      more={
        <Button
          size="sm"
          variant="ghost"
          accessibilityLabel={`Delete ${item.title}`}
          disabled={disabled}
          onPress={confirmDelete}
        >
          <MText className="text-sm text-destructive">Delete</MText>
        </Button>
      }
    />
  )
}
