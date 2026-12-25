import type { Goal, GoalFolder, PlannerConflict, PlannerItem, PlannerItemType } from "./items"

type Field = keyof PlannerConflict
type QuietField = "folderId" | "parentId" | "hidden" | "order"

const FIELDS: Record<PlannerItemType, readonly Field[]> = {
  todo: ["title", "description", "dueDate", "completedAt"],
  goal: ["title", "description", "completedAt"],
  folder: ["title"],
}

/** Fields that are not worth asking about: when both sides changed one, the remote value is used. */
const QUIET_FIELDS: Record<PlannerItemType, readonly QuietField[]> = {
  todo: [],
  goal: ["folderId", "hidden", "order"],
  folder: ["parentId", "hidden"],
}

/** A deleted item, or one that never existed, is `null`. */
export type PlannerItemState = PlannerItem | null

export function isSamePlannerItem(a: PlannerItemState, b: PlannerItemState) {
  if (!a || !b) return a === b
  return [...FIELDS[a.type], ...QUIET_FIELDS[a.type]].every(field => getValue(a, field) === getValue(b, field))
}

/**
 * Three-way merge of two versions of one item that both started from `base`. Where both sides
 * changed a field differently, the remote value is used and the local one is
 * returned in `conflict`. An edit always beats a deletion.
 */
export function mergePlannerItem({ base, local, remote, conflict }: {
  base: PlannerItemState
  local: PlannerItemState
  remote: PlannerItemState
  /** Local values left over from an earlier merge. */
  conflict?: PlannerConflict
}): { item: PlannerItemState; conflict?: PlannerConflict } {
  if (!local || !remote) {
    const remaining = local ?? remote
    if (!remaining || (base && isSamePlannerItem(remaining, base))) return { item: null }
    return local ? { item: local, conflict } : { item: remote }
  }

  const merged: Record<string, unknown> = { ...remote }
  const losing: Record<string, unknown> = { ...conflict }
  for (const field of FIELDS[remote.type]) {
    const before = base ? getValue(base, field) : undefined
    const ours = getValue(local, field)
    const theirs = getValue(remote, field)
    if (ours === theirs || ours === before) continue

    if (theirs === before) {
      merged[field] = ours ?? emptyValue(field)
    } else if (field === "completedAt" && !before && ours && theirs) {
      merged[field] = ours < theirs ? ours : theirs
    } else {
      losing[field] = ours
    }
  }

  for (const field of QUIET_FIELDS[remote.type]) {
    const before = base ? getValue(base, field) : undefined
    const ours = getValue(local, field)
    if (ours !== before && getValue(remote, field) === before) merged[field] = ours ?? undefined
  }

  const item = merged as PlannerItem
  return { item, conflict: openConflict(item, losing as PlannerConflict) }
}

export function applyPlannerConflict(item: PlannerItem, conflict: PlannerConflict): PlannerItem {
  const resolved: Record<string, unknown> = { ...item }
  for (const field of FIELDS[item.type]) {
    const value = conflict[field]
    if (value !== undefined) resolved[field] = value ?? emptyValue(field)
  }
  return resolved as PlannerItem
}

function getValue<F extends Field | QuietField>(item: PlannerItem, field: F) {
  type Values = PlannerConflict & Pick<Goal, "folderId" | "hidden" | "order"> & Pick<GoalFolder, "parentId">
  return (item as Values)[field] ?? null
}

function emptyValue(field: Field) {
  return field === "description" || field === "dueDate" ? undefined : null
}

/** Drops values that no longer differ from the item. */
function openConflict(item: PlannerItem, conflict: PlannerConflict): PlannerConflict | undefined {
  const open = Object.entries(conflict).filter(
    ([field, value]) => getValue(item, field as Field) !== value
  )
  return open.length ? Object.fromEntries(open) : undefined
}
