import { useState } from "react"
import { View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { Input } from "@/components/reusables/Input"
import { MText } from "@/components/reusables/MText"
import type { PlannerItem, PlannerItemType } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"

type RowProps = {
  item: PlannerItem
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
    <View className="gap-2 rounded-lg border border-border px-3 py-2">
      <View className="gap-1">
        <MText className="font-medium">{item.title}</MText>
        {item.description && <MText className="text-sm text-muted-foreground">{item.description}</MText>}
      </View>
      <View className="flex-row flex-wrap gap-2">
        <Button
          variant="outline"
          accessibilityLabel={`${action} ${item.title}`}
          disabled={disabled}
          onPress={() => onChange({ action: completed ? "reopen" : "complete", id: item.id })}
        >
          <MText>{action}</MText>
        </Button>
        <Button variant="ghost" accessibilityLabel={`Edit ${item.title}`} disabled={disabled} onPress={onEdit}>
          <MText>Edit</MText>
        </Button>
      </View>
    </View>
  )
}

const itemTypes = [{ id: "todo", label: "To-do" }, { id: "goal", label: "Goal" }] as const

function ItemEditor({ item, disabled, onCancel, onChange }: Omit<RowProps, "editing" | "onEdit">) {
  const [type, setType] = useState<PlannerItemType>(item.type)
  const [title, setTitle] = useState(item.title)
  const [description, setDescription] = useState(item.description ?? "")

  return (
    <View className="gap-3 rounded-lg border border-border px-3 py-3">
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
            { action: "edit", id: item.id, draft: { type, title, description } },
            { onSuccess: onCancel }
          )}
        >
          <MText>Save</MText>
        </Button>
        <Button variant="ghost" disabled={disabled} onPress={onCancel}><MText>Cancel</MText></Button>
      </View>
    </View>
  )
}
