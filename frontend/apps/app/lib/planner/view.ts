import type { TranslationKey } from "@/lib/i18n"

export const plannerViews = [
  { id: "todo", title: "Todos", titleKey: "planner.todos" as TranslationKey },
  { id: "goal", title: "Goals", titleKey: "planner.goals" as TranslationKey },
  { id: "stats", title: "Stats", titleKey: "planner.stats" as TranslationKey },
] as const

export type PlannerView = (typeof plannerViews)[number]["id"]

/** Reads the `view` route param, falling back to to-dos for missing or unknown values. */
export function parsePlannerView(param: string | string[] | undefined): PlannerView {
  const value = Array.isArray(param) ? param[0] : param
  return plannerViews.find(view => view.id === value)?.id ?? "todo"
}
