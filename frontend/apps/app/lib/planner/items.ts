export type PlannerItemType = "todo" | "goal"

export type PlannerItem = {
  id: string
  type: PlannerItemType
  title: string
  description?: string
  createdAt: string
  completedAt: string | null
}

type CompletedItem = PlannerItem & { completedAt: string }

function isCompleted(item: PlannerItem): item is CompletedItem {
  return item.completedAt !== null
}

function newestCompletionFirst(a: CompletedItem, b: CompletedItem) {
  return b.completedAt.localeCompare(a.completedAt)
}

export function getPlannerList(items: PlannerItem[], type: PlannerItemType) {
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
