import AsyncStorage from "@react-native-async-storage/async-storage"
import { randomUUID } from "expo-crypto"
import { t } from "@/lib/i18n"

import type { GoalPlacement } from "./goalTree"
import type { Goal, GoalFolder, PlannerConflict, PlannerEntry, PlannerItem, PlannerItemRef, PlannerItemType, Todo } from "./items"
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
  folder: "memoneo:planner:goal-folder:",
}
const ALL_TYPES: PlannerItemType[] = ["todo", "goal", "folder"]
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
  | Pick<Goal, "type" | "title" | "description" | "folderId">
  | Pick<GoalFolder, "type" | "title" | "description" | "parentId">

export type PlannerChange =
  | { action: "add"; draft: ItemDraft }
  /** `original` is what the editor opened with, as a sync may have changed the item since. */
  | { action: "edit"; original: PlannerItem; draft: ItemDraft }
  | { action: "complete" | "reopen" | "hide" | "unhide" | "delete"; item: PlannerItemRef }
  | { action: "move"; placements: GoalPlacement[] }
  | { action: "resolve"; item: PlannerItemRef; use: "current" | "other" }

export async function listPlannerItems(): Promise<PlannerEntry[]> {
  const [records, ownerId] = await Promise.all([
    listPlannerRecords(ALL_TYPES),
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
  if (change.action === "move") {
    for (const { id, folderId, order } of change.placements) {
      await updatePlannerRecord({ type: "goal", id }, record =>
        record && { ...record, item: { ...record.item, folderId, order } as Goal }
      )
    }
    return
  }
  if (change.action === "delete" && change.item.type === "folder") await emptyFolder(change.item.id)

  const ref = change.action === "edit" ? change.original : change.item
  await updatePlannerRecord(ref, record => {
    if (!record || record.deleted) throw new Error(t("planner.itemNotFound"))
    return changeRecord(record, change)
  })
}

/** Moves the content of a folder to where the folder is. */
async function emptyFolder(id: string) {
  const items = await listPlannerItems()
  const folder = items.find((item): item is GoalFolder => item.type === "folder" && item.id === id)
  for (const item of items) {
    const patch =
      item.type === "goal" && item.folderId === id ? { folderId: folder?.parentId }
      : item.type === "folder" && item.parentId === id ? { parentId: folder?.parentId }
      : undefined
    if (!patch) continue
    await updatePlannerRecord(item, record =>
      record && { ...record, item: { ...record.item, ...patch } as PlannerItem }
    )
  }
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
  change: Exclude<PlannerChange, { action: "add" | "move" }>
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
    case "hide":
    case "unhide":
      return { ...record, item: { ...item, hidden: change.action === "hide" || undefined } as PlannerItem }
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
  for (const record of await listPlannerRecords(ALL_TYPES)) {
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
  if (!title) throw new Error(t("planner.enterTitle"))
  return { ...draft, title, description: draft.description?.trim() || undefined }
}
