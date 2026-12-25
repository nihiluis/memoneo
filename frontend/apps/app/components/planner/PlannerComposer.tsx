import { Plus } from "lucide-react-native"
import { useState } from "react"
import { Pressable } from "react-native"

import { MText } from "@/components/reusables/MText"
import type { Goal, Todo } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"

import { PlannerItemForm } from "./PlannerItemForm"

type PlannerComposerProps = {
  type: (Goal | Todo)["type"]
  /** Folder a new goal is added to. */
  folderId?: string
  today: string
  disabled: boolean
  open: boolean
  onOpen?: () => void
  onClose: () => void
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

export function PlannerComposer({
  type, folderId, today, disabled, open, onOpen, onClose, onChange,
}: PlannerComposerProps) {
  // A new key empties the form, which stays open to add several items in a row.
  const [added, setAdded] = useState(0)
  const label = type === "goal" ? "Add goal" : "Add todo"

  if (open) {
    return (
      <PlannerItemForm
        key={added}
        initial={{ type, title: "" }}
        today={today}
        submitLabel={label}
        disabled={disabled}
        onSubmit={draft =>
          onChange(
            { action: "add", draft: draft.type === "goal" ? { ...draft, folderId } : draft },
            { onSuccess: () => setAdded(count => count + 1) }
          )
        }
        onCancel={onClose}
      />
    )
  }

  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      className="min-h-11 flex-row items-center gap-1 rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
      onPress={onOpen}
    >
      <Plus size={20} color="#3b82f6" style={{ marginHorizontal: 10 }} />
      <MText className="px-2 text-muted-foreground">{label}</MText>
    </Pressable>
  )
}
