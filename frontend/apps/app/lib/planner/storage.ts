import AsyncStorage from "@react-native-async-storage/async-storage"
import { randomUUID } from "expo-crypto"

import type { Goal, PlannerConflict, PlannerEntry, PlannerItem, PlannerItemRef, PlannerItemType, Todo } from "./items"
import { withPlannerLock } from "./lock"
import {
  applyPlannerConflict,
  isSamePlannerItem,
  mergePlannerItem,
  type PlannerItemState,
} from "./merge"

const KEY_PREFIXES: Record<PlannerItemType, string> = {
  todo: "memoneo:planner:todo:",
  goal: "memoneo:planner:goal:",
}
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

export type ItemDraft =
  | Pick<Todo, "type" | "title" | "description" | "dueDate">
  | Pick<Goal, "type" | "title" | "description">

export type PlannerChange =
  | { action: "add"; draft: ItemDraft }
  /** `original` is what the editor opened with, as a sync may have changed the item since. */
  | { action: "edit"; original: PlannerItem; draft: ItemDraft }
  | { action: "complete" | "reopen" | "delete"; item: PlannerItemRef }
  | { action: "resolve"; item: PlannerItemRef; use: "current" | "other" }

export async function listPlannerItems(): Promise<PlannerEntry[]> {
  const [records, ownerId] = await Promise.all([
    listPlannerRecords(["todo", "goal"]),
    AsyncStorage.getItem(OWNER_KEY),
  ])
  return records
    .filter(record => !record.deleted && (!record.ownerId || record.ownerId === ownerId))
    .map(({ item, conflict }) => (conflict ? { ...item, conflict } : item))
}

export async function savePlannerChange(change: PlannerChange): Promise<void> {
  if (change.action === "add") {
    await addPlannerItem(change.draft)
    return
  }

  const ref = change.action === "edit" ? change.original : change.item
  await updatePlannerRecord(ref, record => {
    if (!record || record.deleted) throw new Error("This planner item could not be found.")
    return changeRecord(record, change)
  })
}

export async function addPlannerItem(draft: ItemDraft): Promise<PlannerItem> {
  const item: PlannerItem = {
    ...normalizeDraft(draft),
    id: randomUUID(),
    createdAt: new Date().toISOString(),
    completedAt: null,
  }
  const ownerId = (await AsyncStorage.getItem(OWNER_KEY)) ?? undefined
  await updatePlannerRecord(item, () => ({ item, base: null, baseVersion: 0, ownerId }))
  return item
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
        local: { ...change.original, ...normalizeDraft(change.draft) } as PlannerItem,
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

export async function listPlannerRecords(types: PlannerItemType[]): Promise<PlannerRecord[]> {
  const keys = (await AsyncStorage.getAllKeys()).filter(key =>
    types.some(type => key.startsWith(KEY_PREFIXES[type]))
  )
  if (!keys.length) return []

  const entries = await AsyncStorage.multiGet(keys)
  return entries.flatMap(([, value]) => (value === null ? [] : [JSON.parse(value) as PlannerRecord]))
}

/** Reads and writes a record in one step; returning undefined removes it. */
export function updatePlannerRecord(
  { type, id }: PlannerItemRef,
  update: (record: PlannerRecord | undefined) => PlannerRecord | undefined
): Promise<PlannerRecord | undefined> {
  const key = KEY_PREFIXES[type] + id
  return withPlannerLock("write", async () => {
    const value = await AsyncStorage.getItem(key)
    const record = update(value === null ? undefined : (JSON.parse(value) as PlannerRecord))
    if (record) await AsyncStorage.setItem(key, JSON.stringify(record))
    else if (value !== null) await AsyncStorage.removeItem(key)
    return record
  })
}

/** Shows this account's items on the device, giving it those made before anyone signed in. */
export async function claimPlannerItems(userId: string) {
  await AsyncStorage.setItem(OWNER_KEY, userId)
  for (const record of await listPlannerRecords(["todo", "goal"])) {
    if (record.ownerId) continue
    await updatePlannerRecord(record.item, current =>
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
  return { ...draft, title, description: draft.description?.trim() || undefined }
}
