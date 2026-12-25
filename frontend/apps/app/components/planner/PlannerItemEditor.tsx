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
  const otherType = original.type === "goal" ? "todo" : "goal"

  function save(draft: ItemDraft) {
    onChange({ action: "edit", id: item.id, original, draft }, { onSuccess: onCancel })
  }

  function confirmDelete() {
    Alert.alert(`Delete “${item.title}”?`, "This can’t be undone.", [
      { text: "Cancel", style: "cancel" },
      {
        text: "Delete",
        style: "destructive",
        onPress: () => onChange({ action: "delete", id: item.id }, { onSuccess: onCancel }),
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
      renderMore={draft => (
        <>
          <Button
            size="sm"
            variant="outline"
            disabled={disabled || !draft.title.trim()}
            onPress={() => save({ ...draft, type: otherType })}
          >
            <MText className="text-sm">{otherType === "goal" ? "Turn into goal" : "Turn into to-do"}</MText>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            accessibilityLabel={`Delete ${item.title}`}
            disabled={disabled}
            onPress={confirmDelete}
          >
            <MText className="text-sm text-destructive">Delete</MText>
          </Button>
        </>
      )}
    />
  )
}
