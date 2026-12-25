import { describe, expect, it } from "vitest"

import { getGoalTreeRows, getVisibleGoals, moveGoal, parseGoalTargetId, toGoalTargetId, type GoalTarget } from "./goalTree"
import type { Goal, GoalFolder, PlannerItem } from "./items"

const goal = (id: string, more: Partial<Goal> = {}): Goal =>
  ({ id, type: "goal", title: id, createdAt: "2026-01-01", completedAt: null, ...more })
const folder = (id: string, more: Partial<GoalFolder> = {}): GoalFolder =>
  ({ id, type: "folder", title: id, createdAt: "2026-01-01", completedAt: null, ...more })

function list(items: PlannerItem[], { showHidden = false, collapsed = [] as string[] } = {}) {
  return getGoalTreeRows(items, { showHidden, collapsed: new Set(collapsed) }).map(row =>
    "  ".repeat(row.depth) + (row.kind === "goal" ? row.goal.id : `${row.folder.id}/${row.count}`) + (row.hidden ? " hidden" : "")
  )
}
function move(items: PlannerItem[], id: string, target: GoalTarget) {
  const placements = moveGoal(items, id, target)
  return items.map(item => ({ ...item, ...placements.find(placement => placement.id === item.id) }) as PlannerItem)
}

describe("goal tree", () => {
  const items = [
    folder("Work"), folder("2027", { parentId: "Work" }), folder("Home", { hidden: true }),
    goal("publish", { folderId: "2027" }), goal("paint", { folderId: "Home" }),
    goal("old"), goal("new", { createdAt: "2026-02-01" }), goal("lost", { folderId: "deleted", createdAt: "2025-01-01" }),
    goal("secret", { folderId: "Work", hidden: true }), goal("done", { folderId: "Home", completedAt: "2026-03-01" }),
  ]

  it("lists folders before goals, and goals of missing folders at the top level", () => {
    expect(list(items)).toEqual(["Work/0", "  2027/1", "    publish", "new", "old", "lost"])
    expect(list(items, { collapsed: ["Work"] })).toEqual(["Work/0", "new", "old", "lost"])
  })

  it("shows hidden items and the content of hidden folders on request", () => {
    expect(list(items, { showHidden: true })).toEqual([
      "Home/1 hidden", "  paint hidden", "Work/1", "  2027/1", "    publish", "  secret hidden", "new", "old", "lost",
    ])
    expect(getVisibleGoals(items).completed).toEqual([])
    expect(getVisibleGoals(items, true).completed.map(({ id }) => id)).toEqual(["done"])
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
