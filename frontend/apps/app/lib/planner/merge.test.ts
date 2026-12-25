import { describe, expect, it } from "vitest"

import type { Goal, PlannerItem, Todo } from "./items"
import { applyPlannerConflict, isSamePlannerItem, mergePlannerItem } from "./merge"

const base: Todo = {
  id: "1", type: "todo", title: "Paint", description: "Hallway", createdAt: "2026-01-01", completedAt: null,
}
const merge = (local: Partial<Todo> | null, remote: Partial<Todo> | null, from: PlannerItem | null = base) =>
  mergePlannerItem({ base: from, local: local && { ...base, ...local }, remote: remote && { ...base, ...remote } })

describe("mergePlannerItem", () => {
  it("takes changes from either side, and combines changes to different fields", () => {
    expect(merge({ title: "Local" }, {})).toEqual({ item: { ...base, title: "Local" } })
    expect(merge({}, { title: "Remote" })).toEqual({ item: { ...base, title: "Remote" } })
    expect(merge({ title: "Local", description: undefined }, { completedAt: "2026-02-01" }))
      .toEqual({ item: { ...base, title: "Local", description: undefined, completedAt: "2026-02-01" } })
  })

  it("has no conflict when both sides agree or both completed the item", () => {
    expect(merge({ title: "Same" }, { title: "Same" })).toEqual({ item: { ...base, title: "Same" } })
    expect(merge({ completedAt: "2026-02-01" }, { completedAt: "2026-02-02" }).item?.completedAt).toBe("2026-02-01")
    expect(merge({ completedAt: "2026-02-03" }, { completedAt: "2026-02-02" }))
      .toEqual({ item: { ...base, completedAt: "2026-02-02" } })
  })

  it("keeps the remote value and remembers the local one when both changed a field", () => {
    const merged = merge({ title: "Local", description: undefined }, { title: "Remote", description: "Kitchen" })
    expect(merged).toEqual({
      item: { ...base, title: "Remote", description: "Kitchen" },
      conflict: { title: "Local", description: null },
    })
    expect(applyPlannerConflict(merged.item!, merged.conflict!))
      .toEqual({ ...base, title: "Local", description: undefined })
  })

  it("merges due dates like other fields", () => {
    expect(merge({ dueDate: "2026-02-01" }, { title: "Remote" }).item)
      .toEqual({ ...base, title: "Remote", dueDate: "2026-02-01" })
    const merged = merge({ dueDate: undefined }, { dueDate: "2026-02-02" }, { ...base, dueDate: "2026-02-01" })
    expect(merged.conflict).toEqual({ dueDate: null })
    expect(applyPlannerConflict(merged.item!, merged.conflict!)).toEqual({ ...base, dueDate: undefined })
  })

  it("merges goals", () => {
    const goal: Goal = { id: "1", type: "goal", title: "Publish", createdAt: "2026-01-01", completedAt: null }
    expect(mergePlannerItem({ base: goal, local: { ...goal, title: "Launch" }, remote: { ...goal, description: "Site" } }))
      .toEqual({ item: { ...goal, title: "Launch", description: "Site" } })
  })

  it("merges the place and visibility of goals without asking", () => {
    const goal: Goal = { id: "1", type: "goal", title: "Publish", createdAt: "2026-01-01", completedAt: null, order: 1 }
    expect(mergePlannerItem({ base: goal, local: { ...goal, order: 2, hidden: true }, remote: { ...goal, folderId: "a", order: 3 } }))
      .toEqual({ item: { ...goal, folderId: "a", order: 3, hidden: true } })
    expect(isSamePlannerItem(goal, { ...goal, order: 2 })).toBe(false)
  })

  it("keeps earlier conflicts until they no longer differ", () => {
    const args = { base, local: base, conflict: { title: "Mine" } }
    expect(mergePlannerItem({ ...args, remote: { ...base, description: "Kitchen" } }).conflict).toEqual({ title: "Mine" })
    expect(mergePlannerItem({ ...args, remote: { ...base, title: "Mine" } }).conflict).toBeUndefined()
  })

  it("deletes unchanged items but keeps edited ones", () => {
    expect(merge(null, {}).item).toBeNull()
    expect(merge({}, null).item).toBeNull()
    expect(merge(null, null).item).toBeNull()
    expect(merge(null, { title: "Remote" }).item?.title).toBe("Remote")
    expect(merge({ title: "Local" }, null).item?.title).toBe("Local")
  })
})
