import AsyncStorage from "@react-native-async-storage/async-storage"
import { randomUUID } from "expo-crypto"

import type { PlannerConflict, PlannerEntry, PlannerItem } from "./items"
import { withPlannerLock } from "./lock"
import {
  applyPlannerConflict,
  isSamePlannerItem,
  mergePlannerItem,
  type PlannerItemState,
} from "./merge"

const ITEM_KEY_PREFIX = "memoneo:planner:item:"
const OWNER_KEY = "memoneo:planner:owner"

/** Everything about an item is one stored value, so that it is always saved together. */
export type PlannerRecord = {
  item: PlannerItem
  deleted?: boolean
  /** Content of the last synced version; `item` differing from it means there is something to upload. */
  base: PlannerItemState
  /** Last synced server version, or 0 if the server does not have the item. */
  baseVersion: number
  /** Content of an upload whose reply has not arrived. It may or may not have been saved. */
  sent?: PlannerItemState
  conflict?: PlannerConflict
  /** Account the item belongs to; unset until someone signs in on this device. */
  ownerId?: string
}

export type ItemDraft = Pick<PlannerItem, "type" | "title" | "description" | "dueDate">

export type PlannerChange =
  | { action: "add"; draft: ItemDraft }
  /** `original` is what the editor opened with, as a sync may have changed the item since. */
  | { action: "edit"; id: string; original: PlannerItem; draft: ItemDraft }
  | { action: "complete" | "reopen" | "delete"; id: string }
  | { action: "resolve"; id: string; use: "current" | "other" }

export async function listPlannerItems(): Promise<PlannerEntry[]> {
  const [records, ownerId] = await Promise.all([listPlannerRecords(), AsyncStorage.getItem(OWNER_KEY)])
  return records
    .filter(record => !record.deleted && (!record.ownerId || record.ownerId === ownerId))
    .map(({ item, conflict }) => (conflict ? { ...item, conflict } : item))
}

export async function savePlannerChange(change: PlannerChange): Promise<void> {
  if (change.action === "add") {
    const item: PlannerItem = {
      ...normalizeDraft(change.draft),
      id: randomUUID(),
      createdAt: new Date().toISOString(),
      completedAt: null,
    }
    const ownerId = (await AsyncStorage.getItem(OWNER_KEY)) ?? undefined
    await updatePlannerRecord(item.id, () => ({ item, base: null, baseVersion: 0, ownerId }))
    return
  }

  await updatePlannerRecord(change.id, record => {
    if (!record || record.deleted) throw new Error("This planner item could not be found.")
    return changeRecord(record, change)
  })
}

function changeRecord(
  record: PlannerRecord,
  change: Exclude<PlannerChange, { action: "add" }>
): PlannerRecord | undefined {
  const { item, conflict } = record
  switch (change.action) {
    case "edit": {
      const merged = mergePlannerItem({
        base: change.original,
        local: { ...change.original, ...normalizeDraft(change.draft) },
        remote: item,
        conflict,
      })
      return { ...record, item: merged.item ?? item, conflict: merged.conflict }
    }
    case "complete":
      return { ...record, item: { ...item, completedAt: item.completedAt ?? new Date().toISOString() } }
    case "reopen":
      return { ...record, item: { ...item, completedAt: null } }
    case "delete":
      // Without an account nothing can have been uploaded, so no marker is needed.
      return record.ownerId ? { ...record, deleted: true, conflict: undefined } : undefined
    case "resolve":
      return {
        ...record,
        item: change.use === "other" && conflict ? applyPlannerConflict(item, conflict) : item,
        conflict: undefined,
      }
  }
}

export async function listPlannerRecords(): Promise<PlannerRecord[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(ITEM_KEY_PREFIX))
  if (!keys.length) return []

  const entries = await AsyncStorage.multiGet(keys)
  return entries.flatMap(([, value]) => (value === null ? [] : [parseRecord(value)]))
}

/** Reads and writes a record in one step; returning undefined removes it. */
export function updatePlannerRecord(
  id: string,
  update: (record: PlannerRecord | undefined) => PlannerRecord | undefined
): Promise<PlannerRecord | undefined> {
  return withPlannerLock("write", async () => {
    const value = await AsyncStorage.getItem(ITEM_KEY_PREFIX + id)
    const record = update(value === null ? undefined : parseRecord(value))
    if (record) await AsyncStorage.setItem(ITEM_KEY_PREFIX + id, JSON.stringify(record))
    else if (value !== null) await AsyncStorage.removeItem(ITEM_KEY_PREFIX + id)
    return record
  })
}

/** Shows this account's items on the device, giving it those made before anyone signed in. */
export async function claimPlannerItems(userId: string) {
  await AsyncStorage.setItem(OWNER_KEY, userId)
  for (const record of await listPlannerRecords()) {
    if (record.ownerId) continue
    await updatePlannerRecord(record.item.id, current =>
      current && { ...current, ownerId: current.ownerId ?? userId }
    )
  }
}

export function needsUpload(record: PlannerRecord) {
  return record.baseVersion === 0 || !isSamePlannerItem(record.base, getRecordState(record))
}

export function getRecordState(record: PlannerRecord): PlannerItemState {
  return record.deleted ? null : record.item
}

function normalizeDraft(draft: ItemDraft): ItemDraft {
  const title = draft.title.trim()
  if (!title) throw new Error("Enter a title.")
  return {
    type: draft.type,
    title,
    description: draft.description?.trim() || undefined,
    // Only to-dos are due on a day.
    dueDate: draft.type === "todo" ? draft.dueDate : undefined,
  }
}

function parseRecord(value: string): PlannerRecord {
  const parsed = JSON.parse(value) as PlannerRecord | PlannerItem
  // Items saved before sync existed were stored without a record around them.
  return "item" in parsed ? parsed : { item: parsed, base: null, baseVersion: 0 }
}
