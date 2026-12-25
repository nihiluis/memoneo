export const plannerViews = [
  { id: "today", title: "Today" },
  { id: "upcoming", title: "Upcoming" },
  { id: "todo", title: "To-dos" },
  { id: "goal", title: "Goals" },
  { id: "stats", title: "Stats" },
] as const

export type PlannerView = (typeof plannerViews)[number]["id"]

/** Reads the `view` route param, falling back to to-dos for missing or unknown values. */
export function parsePlannerView(param: string | string[] | undefined): PlannerView {
  const value = Array.isArray(param) ? param[0] : param
  return plannerViews.find(view => view.id === value)?.id ?? "todo"
}
