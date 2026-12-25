import { useState } from "react"
import { View } from "react-native"

import { Button } from "@/components/reusables/Button"
import { Input } from "@/components/reusables/Input"
import { MText } from "@/components/reusables/MText"
import { getPlannerList, type PlannerItem, type PlannerItemType } from "@/lib/planner/items"
import type { PlannerChange } from "@/lib/planner/storage"

import { PlannerRow } from "./PlannerRow"

type ChangeHandler = (change: PlannerChange, options?: { onSuccess: () => void }) => void

type PlannerListProps = {
  items: PlannerItem[]
  type: PlannerItemType
  saving: boolean
  onChange: ChangeHandler
}

export function PlannerList({ items, type, saving, onChange }: PlannerListProps) {
  const [title, setTitle] = useState("")
  const [showCompleted, setShowCompleted] = useState(false)
  const [editingId, setEditingId] = useState<string>()
  const { open, completed } = getPlannerList(items, type)
  const name = type === "goal" ? "goal" : "to-do"
  const completedLabel = type === "goal" ? "Achieved" : "Completed"
  const addDisabled = saving || !title.trim()

  function addItem() {
    if (addDisabled) return
    onChange({ action: "add", draft: { type, title } }, { onSuccess: () => setTitle("") })
  }

  function renderItem(item: PlannerItem) {
    return (
      <PlannerRow
        key={item.id}
        item={item}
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
      <View className="flex-row items-center gap-2">
        <View className="flex-1">
          <Input
            accessibilityLabel={`New ${name}`}
            placeholder={`Add a ${name}`}
            value={title}
            onChangeText={setTitle}
            editable={!saving}
            returnKeyType="done"
            onSubmitEditing={addItem}
          />
        </View>
        <Button accessibilityLabel={`Add ${name}`} disabled={addDisabled} onPress={addItem}>
          <MText>Add</MText>
        </Button>
      </View>
      <View className="gap-2">
        {open.length ? open.map(renderItem) : (
          <MText className="py-2 text-muted-foreground">No open {name}s.</MText>
        )}
      </View>
      {completed.length > 0 && (
        <View className="gap-2">
          <Button
            variant="ghost"
            className="justify-start px-0"
            accessibilityState={{ expanded: showCompleted }}
            onPress={() => setShowCompleted(value => !value)}
          >
            <MText className="font-semibold">{completedLabel} ({completed.length})</MText>
          </Button>
          {showCompleted && completed.map(renderItem)}
        </View>
      )}
    </View>
  )
}
