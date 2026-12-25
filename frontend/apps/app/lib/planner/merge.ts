import type { PlannerConflict, PlannerItem } from "./items"

const FIELDS = ["type", "title", "description", "dueDate", "completedAt"] as const

/** A deleted item, or one that never existed, is `null`. */
export type PlannerItemState = PlannerItem | null

export function isSamePlannerItem(a: PlannerItemState, b: PlannerItemState) {
  if (!a || !b) return a === b
  return FIELDS.every(field => (a[field] ?? null) === (b[field] ?? null))
}

/**
 * Three-way merge of two versions that both started from `base`. Where both sides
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
  for (const field of FIELDS) {
    const before = base ? base[field] ?? null : undefined
    const ours = local[field] ?? null
    const theirs = remote[field] ?? null
    if (ours === theirs || ours === before) continue

    if (theirs === before) {
      merged[field] = ours ?? emptyValue(field)
    } else if (field === "completedAt" && !before && ours && theirs) {
      merged[field] = ours < theirs ? ours : theirs
    } else {
      losing[field] = ours
    }
  }

  const item = merged as PlannerItem
  return { item, conflict: openConflict(item, losing as PlannerConflict) }
}

export function applyPlannerConflict(item: PlannerItem, conflict: PlannerConflict): PlannerItem {
  const resolved: Record<string, unknown> = { ...item }
  for (const field of FIELDS) {
    const value = conflict[field]
    if (value !== undefined) resolved[field] = value ?? emptyValue(field)
  }
  return resolved as PlannerItem
}

function emptyValue(field: (typeof FIELDS)[number]) {
  return field === "description" || field === "dueDate" ? undefined : null
}

/** Drops values that no longer differ from the item. */
function openConflict(item: PlannerItem, conflict: PlannerConflict): PlannerConflict | undefined {
  const open = Object.entries(conflict).filter(
    ([field, value]) => (item[field as keyof PlannerConflict] ?? null) !== value
  )
  return open.length ? Object.fromEntries(open) : undefined
}
