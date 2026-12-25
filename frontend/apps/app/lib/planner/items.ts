import { getVisibleGoals } from "./goalTree"
import type { PlannerView } from "./view"

type PlannerItemBase = {
  id: string
  title: string
  description?: string
  createdAt: string
  completedAt: string | null
}

export type Todo = PlannerItemBase & {
  type: "todo"
  /** Day the to-do is due, as `YYYY-MM-DD`. */
  dueDate?: string
}

export type Goal = PlannerItemBase & {
  type: "goal"
  folderId?: string
  hidden?: boolean
  /** Position among the goals of a folder, lowest first. Unset until the goal is moved. */
  order?: number
}

/** Groups goals. Folders are never completed. */
export type GoalFolder = PlannerItemBase & {
  type: "folder"
  parentId?: string
  hidden?: boolean
}

/** Each type is stored and synced apart, but edited in the same way. */
export type PlannerItem = Todo | Goal | GoalFolder
export type PlannerItemType = PlannerItem["type"]
/** Ids are only unique within a type. */
export type PlannerItemRef = Pick<PlannerItem, "type" | "id">

/** This device's values for fields that another device changed differently. */
export type PlannerConflict = {
  title?: string
  description?: string | null
  dueDate?: string | null
  completedAt?: string | null
}

export type PlannerEntry = PlannerItem & { conflict?: PlannerConflict }

type Completed<T extends PlannerItem> = T & { completedAt: string }
type CompletedItem = Completed<PlannerItem>

function isCompleted<T extends PlannerItem>(item: T): item is Completed<T> {
  return item.completedAt !== null
}

function newestCompletionFirst(a: { completedAt: string }, b: { completedAt: string }) {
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

type Due<T extends PlannerItem> = T & Todo & { dueDate: string }

/** Open to-dos by when they are due, earliest first. */
export function getDueTodos<T extends PlannerItem>(items: T[], today: string) {
  const due = items
    .filter((item): item is Due<T> => item.type === "todo" && !isCompleted(item) && !!item.dueDate)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || a.createdAt.localeCompare(b.createdAt))
  return {
    overdue: due.filter(item => item.dueDate < today),
    today: due.filter(item => item.dueDate === today),
    upcoming: due.filter(item => item.dueDate > today),
    undated: getPlannerList(items, "todo").open.filter(item => item.type === "todo" && !item.dueDate),
  }
}

/** Number shown next to a view, or undefined if it has none. */
export function countOpenItems(items: PlannerItem[], view: PlannerView) {
  if (view === "stats") return undefined
  return (view === "goal" ? getVisibleGoals(items) : getPlannerList(items, view)).open.length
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
