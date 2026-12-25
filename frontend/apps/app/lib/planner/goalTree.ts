import type { Goal, GoalFolder, PlannerItem } from "./items"

/** Distance between goals that are placed next to each other without a gap to fit in. */
const ORDER_STEP = 1000

export type GoalTreeRow<G extends Goal = Goal> = {
  depth: number
  /** Hidden itself, or inside a hidden folder. */
  hidden: boolean
} & (
  | { kind: "folder"; folder: GoalFolder; topFolder: GoalFolder; count: number }
  | { kind: "goal"; goal: G }
)

type GoalOf<T extends PlannerItem> = Extract<T, { type: "goal" }>

function isGoal<T extends PlannerItem>(item: T): item is GoalOf<T> {
  return item.type === "goal"
}

function getFolders(items: PlannerItem[]) {
  return new Map(items.flatMap(item => (item.type === "folder" ? [[item.id, item] as const] : [])))
}

/** Goals are listed newest first until they are moved, which is why both share one scale. */
function getOrder(goal: Goal) {
  return goal.order ?? -Date.parse(goal.createdAt)
}

function byOrder(a: Goal, b: Goal) {
  return getOrder(a) - getOrder(b) || a.id.localeCompare(b.id)
}

/** The folder of a goal or folder. One that was deleted on another device counts as none. */
function getParent(item: Goal | GoalFolder, folders: Map<string, GoalFolder>) {
  return folders.get((item.type === "goal" ? item.folderId : item.parentId) ?? "")
}

function isHidden(item: Goal | GoalFolder, folders: Map<string, GoalFolder>): boolean {
  if (item.hidden) return true
  const parent = getParent(item, folders)
  return !!parent && isHidden(parent, folders)
}

/** Goals that are neither hidden nor in a hidden folder, unless `showHidden` is set. */
export function getVisibleGoals<T extends PlannerItem>(items: T[], showHidden = false) {
  const folders = getFolders(items)
  const goals = items.filter(isGoal).filter(goal => showHidden || !isHidden(goal, folders))
  return {
    open: goals.filter(goal => goal.completedAt === null).sort(byOrder),
    completed: goals
      .filter(goal => goal.completedAt !== null)
      .sort((a, b) => b.completedAt!.localeCompare(a.completedAt!)),
  }
}

/** Rows of the open goals in their folders: folders by name, followed by goals in their own order. */
export function getGoalTreeRows<T extends PlannerItem>(
  items: T[],
  { collapsed, showHidden }: { collapsed: ReadonlySet<string>; showHidden: boolean }
) {
  const folders = getFolders(items)
  const { open } = getVisibleGoals(items, showHidden)
  const rows: GoalTreeRow<GoalOf<T>>[] = []

  function addContent(parent: GoalFolder | undefined, topFolder: GoalFolder | undefined, depth: number, inHidden: boolean) {
    const children = [...folders.values()]
      .filter(folder => getParent(folder, folders) === parent && (showHidden || !folder.hidden))
      .sort((a, b) => a.title.localeCompare(b.title) || a.id.localeCompare(b.id))
    for (const folder of children) {
      const hidden = inHidden || !!folder.hidden
      const count = open.filter(goal => getParent(goal, folders) === folder).length
      rows.push({ kind: "folder", folder, topFolder: topFolder ?? folder, count, depth, hidden })
      if (!collapsed.has(folder.id)) addContent(folder, topFolder ?? folder, depth + 1, hidden)
    }
    for (const goal of open) {
      if (getParent(goal, folders) === parent) rows.push({ kind: "goal", goal, depth, hidden: inHidden || !!goal.hidden })
    }
  }

  addContent(undefined, undefined, 0, false)
  return rows
}

export type GoalSide = "before" | "after"
/** Where a held goal can be dropped: next to another goal, or into a folder ("" for none). */
export type GoalTarget = { side: GoalSide; goalId: string } | { folderId: string }

export function toGoalTargetId(target: GoalTarget) {
  return "side" in target ? `goal-${target.side}:${target.goalId}` : `goal-folder:${target.folderId}`
}

export function parseGoalTargetId(targetId: string): GoalTarget | undefined {
  const [, kind, id] = /^goal-(before|after|folder):(.*)$/.exec(targetId) ?? []
  if (!kind) return undefined
  return kind === "folder" ? { folderId: id } : { side: kind as GoalSide, goalId: id }
}

export type GoalPlacement = { id: string; folderId?: string; order: number }

/** Finds what has to be saved to move a goal: usually just that goal, or nothing if it stays in place. */
export function moveGoal(items: PlannerItem[], goalId: string, target: GoalTarget): GoalPlacement[] {
  const folders = getFolders(items)
  const { open } = getVisibleGoals(items, true)
  const goal = open.find(({ id }) => id === goalId)
  const neighbor = "side" in target ? open.find(({ id }) => id === target.goalId) : undefined
  if (!goal || neighbor === goal || ("side" in target && !neighbor)) return []

  const folder = "side" in target ? getParent(neighbor!, folders) : folders.get(target.folderId)
  const folderId = folder?.id
  const content = open.filter(item => getParent(item, folders) === folder)
  const siblings = content.filter(item => item !== goal)
  const index = "side" in target ? siblings.indexOf(neighbor!) + (target.side === "after" ? 1 : 0) : 0
  if (content.indexOf(goal) === index) return []

  const previous = siblings[index - 1]
  const next = siblings[index]
  const low = previous ? getOrder(previous) : -Infinity
  const high = next ? getOrder(next) : Infinity
  const order =
    previous && next ? (low + high) / 2
    : previous ? low + ORDER_STEP
    : next ? high - ORDER_STEP
    : getOrder(goal)
  if (low < order && order < high) return [{ id: goalId, folderId, order }]

  // No number is left between the two, so the whole folder is spaced out again.
  const start = getOrder(siblings[0])
  return [...siblings.slice(0, index), goal, ...siblings.slice(index)].map((item, position) => ({
    id: item.id,
    folderId,
    order: start + position * ORDER_STEP,
  }))
}
