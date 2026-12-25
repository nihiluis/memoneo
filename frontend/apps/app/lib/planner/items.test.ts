import { describe, expect, it } from "vitest"

import { countOpenItems, getDueTodos, getPlannerList, getPlannerStats, type PlannerItem } from "./items"

const item: PlannerItem = {
  id: "portfolio",
  type: "goal",
  title: "Publish the portfolio",
  createdAt: new Date(2025, 11, 1).toISOString(),
  completedAt: null,
}

describe("planner items", () => {
  it("filters by type and orders open and completed items by their respective dates", () => {
    const earlier = { ...item, id: "earlier", createdAt: new Date(2025, 10, 1).toISOString() }
    const completed = { ...item, id: "completed", completedAt: new Date(2026, 0, 1).toISOString() }
    const later = { ...completed, id: "later", completedAt: new Date(2026, 0, 2).toISOString() }
    expect(getPlannerList([earlier, completed, later, item, { ...item, type: "todo" }], "goal"))
      .toEqual({ open: [item, earlier], completed: [later, completed] })
  })

  it("splits open to-dos by due date and leaves out goals, completed and undated ones", () => {
    const due = (id: string, dueDate?: string, more: Partial<PlannerItem> = {}): PlannerItem =>
      ({ ...item, type: "todo", id, dueDate, ...more })
    const items = [
      due("later", "2027-01-02"), due("today", "2026-12-25"), due("tomorrow", "2026-12-26"),
      due("late", "2026-12-24"), due("later still", "2026-11-30"), due("someday"),
      due("done", "2026-12-25", { completedAt: "2026-12-25" }), due("goal", "2026-12-25", { type: "goal" }),
    ]
    const { overdue, today, upcoming } = getDueTodos(items, "2026-12-25")
    expect(overdue.map(({ id }) => id)).toEqual(["later still", "late"])
    expect(today.map(({ id }) => id)).toEqual(["today"])
    expect(upcoming.map(({ id }) => id)).toEqual(["tomorrow", "later"])
    expect(countOpenItems(items, "today", "2026-12-25")).toBe(3)
    expect(countOpenItems(items, "upcoming", "2026-12-25")).toBe(2)
    expect(countOpenItems(items, "todo", "2026-12-25")).toBe(6)
  })

  it("groups current-year completions by local month and excludes reopened items and prior years", () => {
    const goal = { ...item, completedAt: new Date(2026, 0, 1, 0, 1).toISOString() }
    const todo = {
      ...item,
      id: "about-page",
      type: "todo" as const,
      completedAt: new Date(2026, 11, 31, 23, 59).toISOString(),
    }
    const lastYear = { ...item, id: "old", completedAt: new Date(2025, 11, 31, 23, 59).toISOString() }
    const stats = getPlannerStats([item, goal, todo, lastYear], 2026)

    expect(stats.goals).toBe(1)
    expect(stats.todos).toBe(1)
    expect(stats.months[0]).toEqual([goal])
    expect(stats.months[11]).toEqual([todo])
    expect(stats.months.slice(1, 11).flat()).toEqual([])
  })
})
