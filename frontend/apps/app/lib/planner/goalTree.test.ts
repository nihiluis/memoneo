import { describe, expect, it } from "vitest"

import { getGoalTreeRows, moveGoal, parseGoalTargetId, toGoalTargetId, type GoalTarget } from "./goalTree"
import type { Goal, GoalFolder, PlannerItem } from "./items"

const goal = (id: string, more: Partial<Goal> = {}): Goal =>
  ({ id, type: "goal", title: id, createdAt: "2026-01-01", completedAt: null, ...more })
const folder = (id: string, more: Partial<GoalFolder> = {}): GoalFolder =>
  ({ id, type: "folder", title: id, createdAt: "2026-01-01", completedAt: null, ...more })

function list(items: PlannerItem[], { showCompleted = false, collapsed = [] as string[] } = {}) {
  return getGoalTreeRows(items, { showCompleted, today: "2026-12-25", collapsed: new Set(collapsed) }).map(row =>
    "  ".repeat(row.depth) + (row.kind === "goal" ? row.goal.id : `${row.folder.id}/${row.openCount}`)
  )
}
function move(items: PlannerItem[], id: string, target: GoalTarget) {
  const placements = moveGoal(items, id, target)
  return items.map(item => ({ ...item, ...placements.find(placement => placement.id === item.id) }) as PlannerItem)
}

describe("goal tree", () => {
  const items = [
    folder("Work"), folder("2027", { parentId: "Work" }),
    goal("publish", { folderId: "2027" }),
    goal("old"), goal("new", { createdAt: "2026-02-01" }), goal("lost", { folderId: "deleted", createdAt: "2025-01-01" }),
    goal("done", { folderId: "2027", createdAt: "2026-03-01", completedAt: new Date(2026, 11, 24, 23, 59).toISOString() }),
  ]

  it("lists folders before goals, and goals of missing folders at the top level", () => {
    expect(list(items)).toEqual(["Work/0", "  2027/1", "    publish", "new", "old", "lost"])
    expect(list(items, { collapsed: ["Work"] })).toEqual(["Work/0", "new", "old", "lost"])
  })

  it("shows goals completed on earlier days on request, in their place", () => {
    expect(list(items, { showCompleted: true }))
      .toEqual(["Work/0", "  2027/1", "    done", "    publish", "new", "old", "lost"])
  })

  it("keeps goals completed today in place without counting them", () => {
    const achieved = items.map(item =>
      item.id === "publish" || item.id === "old" ? { ...item, completedAt: new Date(2026, 11, 25, 0, 1).toISOString() } : item
    )
    expect(list(achieved)).toEqual(["Work/0", "  2027/0", "    publish", "new", "old", "lost"])
  })

  it("moves a goal by changing only that goal", () => {
    expect(moveGoal(items, "lost", { side: "before", goalId: "old" })).toHaveLength(1)
    expect(list(move(items, "lost", { side: "before", goalId: "old" })).slice(-3)).toEqual(["new", "lost", "old"])
    expect(list(move(items, "new", { side: "after", goalId: "lost" })).slice(-3)).toEqual(["old", "lost", "new"])
    expect(list(move(items, "lost", { side: "before", goalId: "new" })).slice(-3)).toEqual(["lost", "new", "old"])
  })

  it("moves goals between folders", () => {
    expect(list(move(items, "old", { folderId: "2027" }))).toEqual(["Work/0", "  2027/2", "    old", "    publish", "new", "lost"])
    expect(list(move(items, "publish", { folderId: "" })).slice(1)).toEqual(["  2027/0", "publish", "new", "old", "lost"])
    expect(list(move(items, "new", { side: "after", goalId: "publish" })).slice(1, 4)).toEqual(["  2027/2", "    publish", "    new"])
  })

  it("leaves goals that stay in place alone", () => {
    expect(moveGoal(items, "old", { side: "after", goalId: "new" })).toEqual([])
    expect(moveGoal(items, "old", { side: "before", goalId: "old" })).toEqual([])
    expect(moveGoal(items, "old", { side: "before", goalId: "gone" })).toEqual([])
  })

  it("spaces a folder out when there is no room between two goals", () => {
    const tight = [goal("a", { order: 1 }), goal("b", { order: 1 }), goal("c", { order: 2 })]
    expect(moveGoal(tight, "c", { side: "after", goalId: "a" })).toHaveLength(3)
    expect(list(move(tight, "c", { side: "after", goalId: "a" }))).toEqual(["a", "c", "b"])
  })

  it("reads back drop target ids", () => {
    for (const target of [{ side: "before", goalId: "a" }, { side: "after", goalId: "a" }, { folderId: "" }] as GoalTarget[]) {
      expect(parseGoalTargetId(toGoalTargetId(target))).toEqual(target)
    }
    expect(parseGoalTargetId("folder:a")).toBeUndefined()
  })
})
