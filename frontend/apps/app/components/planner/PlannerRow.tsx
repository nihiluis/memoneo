import { useState } from "react"
import { Pressable, View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { Input } from "@/components/reusables/Input"
import { MText } from "@/components/reusables/MText"
import { TransferCheckbox } from "@/components/transfers/TransferCheckbox"
import { Alert } from "@/lib/alert"
import type { PlannerConflict, PlannerEntry, PlannerItemType } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"

type RowProps = {
  item: PlannerEntry
  disabled: boolean
  editing: boolean
  onEdit: () => void
  onCancel: () => void
  onChange: (change: PlannerChange, options?: { onSuccess: () => void }) => void
}

export function PlannerRow({ item, editing, disabled, onEdit, onCancel, onChange }: RowProps) {
  if (editing) {
    return <ItemEditor item={item} disabled={disabled} onCancel={onCancel} onChange={onChange} />
  }

  const completed = item.completedAt !== null
  const action = completed ? "Reopen" : item.type === "goal" ? "Mark achieved" : "Complete"

  return (
    <View className="border-b border-border py-1">
      <View className="flex-row items-start gap-1">
        <TransferCheckbox
          label={`${action} ${item.title}`}
          checked={completed}
          disabled={disabled}
          onPress={() => onChange({ action: completed ? "reopen" : "complete", id: item.id })}
        />
        <Pressable
          accessibilityLabel={`Edit ${item.title}`}
          accessibilityRole="button"
          className="min-h-10 flex-1 justify-center rounded-md px-2 py-2 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          disabled={disabled}
          onPress={onEdit}
        >
          <MText className={completed ? "text-muted-foreground line-through" : ""}>{item.title}</MText>
          {item.description && <MText className="text-sm text-muted-foreground">{item.description}</MText>}
        </Pressable>
      </View>
      {item.conflict && (
        <ItemConflict item={item} conflict={item.conflict} disabled={disabled} onChange={onChange} />
      )}
    </View>
  )
}

function ItemConflict({ item, conflict, disabled, onChange }: Pick<RowProps, "item" | "disabled" | "onChange"> & {
  conflict: PlannerConflict
}) {
  return (
    <View className="mb-2 ml-11 gap-2 rounded-md border border-border px-3 py-3">
      <MText className="text-sm font-semibold">Edited on two devices</MText>
      <MText className="text-sm text-muted-foreground">
        Shown above is the synced version. This device had:
      </MText>
      {describeConflict(conflict).map(line => <MText key={line} className="text-sm">{line}</MText>)}
      <View className="flex-row flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={`Keep synced version of ${item.title}`}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", id: item.id, use: "current" })}
        >
          <MText className="text-sm">Keep synced version</MText>
        </Button>
        <Button
          size="sm"
          variant="outline"
          accessibilityLabel={`Use this device’s version of ${item.title}`}
          disabled={disabled}
          onPress={() => onChange({ action: "resolve", id: item.id, use: "other" })}
        >
          <MText className="text-sm">Use this device’s</MText>
        </Button>
      </View>
    </View>
  )
}

function describeConflict({ title, description, type, completedAt }: PlannerConflict) {
  const lines: string[] = []
  if (title !== undefined) lines.push(`Title: ${title}`)
  if (description !== undefined) lines.push(`Description: ${description ?? "none"}`)
  if (type !== undefined) lines.push(`Type: ${type === "goal" ? "Goal" : "To-do"}`)
  if (completedAt !== undefined) lines.push(completedAt ? "Completed" : "Not completed")
  return lines
}

const itemTypes = [{ id: "todo", label: "To-do" }, { id: "goal", label: "Goal" }] as const

function ItemEditor({ item, disabled, onCancel, onChange }: Omit<RowProps, "editing" | "onEdit">) {
  // A sync can change the item while it is being edited.
  const [original] = useState(item)
  const [type, setType] = useState<PlannerItemType>(item.type)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? "")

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
    <View className="my-2 gap-3 rounded-lg border border-border px-3 py-3">
      <Input accessibilityLabel="Title" value={title} editable={!disabled} onChangeText={setTitle} />
      <Input
        accessibilityLabel="Description"
        placeholder="Description (optional)"
        className="h-20 native:h-20 py-2"
        multiline
        textAlignVertical="top"
        value={description}
        editable={!disabled}
        onChangeText={setDescription}
      />
      <View accessibilityRole="radiogroup" accessibilityLabel="Item type" className="flex-row gap-2">
        {itemTypes.map(option => (
          <Button
            key={option.id}
            accessibilityRole="radio"
            accessibilityState={{ checked: type === option.id }}
            variant={type === option.id ? "default" : "outline"}
            disabled={disabled}
            onPress={() => setType(option.id)}
          >
            <MText>{option.label}</MText>
          </Button>
        ))}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button
          disabled={disabled || !title.trim()}
          onPress={() => onChange(
            { action: "edit", id: item.id, original, draft: { type, title, description } },
            { onSuccess: onCancel }
          )}
        >
          <MText>Save</MText>
        </Button>
        <Button variant="ghost" disabled={disabled} onPress={onCancel}><MText>Cancel</MText></Button>
        <Button
          variant="ghost"
          className="ml-auto"
          accessibilityLabel={`Delete ${item.title}`}
          disabled={disabled}
          onPress={confirmDelete}
        >
          <MText className="text-destructive">Delete</MText>
        </Button>
      </View>
    </View>
  )
}
