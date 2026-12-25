import AsyncStorage from "@react-native-async-storage/async-storage"
import { randomUUID } from "expo-crypto"

import type { PlannerItem } from "./items"

const ITEM_KEY_PREFIX = "memoneo:planner:item:"
type ItemDraft = Pick<PlannerItem, "type" | "title" | "description">

export type PlannerChange =
  | { action: "add"; draft: ItemDraft }
  | { action: "edit"; id: string; draft: ItemDraft }
  | { action: "complete" | "reopen"; id: string }

export async function listPlannerItems(): Promise<PlannerItem[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter(key =>
    key.startsWith(ITEM_KEY_PREFIX)
  )
  if (!keys.length) return []

  const entries = await AsyncStorage.multiGet(keys)
  return entries.flatMap(([, value]) => value === null ? [] : [parseItem(value)])
}

export async function savePlannerChange(change: PlannerChange): Promise<PlannerItem> {
  const now = new Date().toISOString()
  let item: PlannerItem

  if (change.action === "add") {
    item = {
      ...normalizeDraft(change.draft),
      id: randomUUID(),
      createdAt: now,
      completedAt: null,
    }
  } else {
    const value = await AsyncStorage.getItem(ITEM_KEY_PREFIX + change.id)
    if (value === null) throw new Error("This planner item could not be found.")
    const current = parseItem(value)

    if (change.action === "edit") {
      item = { ...current, ...normalizeDraft(change.draft) }
    } else {
      const completedAt = change.action === "complete"
        ? current.completedAt ?? now
        : null
      item = { ...current, completedAt }
    }
  }

  await AsyncStorage.setItem(ITEM_KEY_PREFIX + item.id, JSON.stringify(item))
  return item
}

function normalizeDraft(draft: ItemDraft): ItemDraft {
  const title = draft.title.trim()
  if (!title) throw new Error("Enter a title.")
  return { type: draft.type, title, description: draft.description?.trim() || undefined }
}

function parseItem(value: string): PlannerItem {
  return JSON.parse(value) as PlannerItem
}
