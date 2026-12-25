export type PlannerItemType = "todo" | "goal"

export type PlannerItem = {
  id: string
  type: PlannerItemType
  title: string
  description?: string
  createdAt: string
  completedAt: string | null
}

/** This device's values for fields that another device changed differently. */
export type PlannerConflict = {
  type?: PlannerItemType
  title?: string
  description?: string | null
  completedAt?: string | null
}

export type PlannerEntry = PlannerItem & { conflict?: PlannerConflict }

type Completed<T extends PlannerItem> = T & { completedAt: string }
type CompletedItem = Completed<PlannerItem>

function isCompleted<T extends PlannerItem>(item: T): item is Completed<T> {
  return item.completedAt !== null
}

function newestCompletionFirst(a: CompletedItem, b: CompletedItem) {
  return b.completedAt.localeCompare(a.completedAt)
}

export function getPlannerList<T extends PlannerItem>(items: T[], type: PlannerItemType) {
  const matching = items.filter(item => item.type === type)
  return {
    open: matching
      .filter(item => !isCompleted(item))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    completed: matching.filter(isCompleted).sort(newestCompletionFirst),
  }
}

export function getPlannerStats(items: PlannerItem[], year: number) {
  const months = Array.from({ length: 12 }, (): CompletedItem[] => [])
  let goals = 0
  let todos = 0

  for (const item of items.filter(isCompleted).sort(newestCompletionFirst)) {
    const date = new Date(item.completedAt)
    if (date.getFullYear() !== year) continue

    months[date.getMonth()].push(item)
    if (item.type === "goal") goals++
    else todos++
  }

  return { goals, todos, months }
}
