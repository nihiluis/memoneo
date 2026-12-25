import type { Note } from "@memoneo/shared"
import { atom } from "jotai"

import type { Goal } from "@/lib/planner/items"
import type { PaletteName } from "@/lib/theme/palette"

export type DragItem = { label: string; color: PaletteName } & (
  | { kind: "note"; note: Note }
  | { kind: "line"; text: string }
  | { kind: "goal"; goal: Goal }
)

/** Target ids say what a drop does: `folder:<path>`, `bin` or `day:<YYYY-MM-DD>`. Those for goals are in `lib/planner/goalTree`. */
export const BIN_TARGET = "bin"
export const folderTarget = (path: string) => `folder:${path}`
export const dayTarget = (day: string) => `day:${day}`

/** What is being held, or null. */
export const dragItemAtom = atom<DragItem | null>(null)
/** The target below the held item, or null. */
export const hoveredTargetAtom = atom<string | null>(null)
/** The target something was just dropped on, which reacts with a bounce. */
export const landedTargetAtom = atom<{ id: string; at: number } | null>(null)

export type Rect = { x: number; y: number; width: number; height: number }
export type DropArea = { id: string; accepts: DragItem["kind"]; measure: () => Promise<Rect | null> }

const dropAreas = new Set<DropArea>()

export function registerDropArea(area: DropArea) {
  dropAreas.add(area)
  return () => {
    dropAreas.delete(area)
  }
}

export type MeasuredArea = { id: string; rect: Rect }

export async function measureDropAreas(kind: DragItem["kind"]): Promise<MeasuredArea[]> {
  const areas = await Promise.all(
    [...dropAreas]
      .filter(area => area.accepts === kind)
      .map(async ({ id, measure }) => ({ id, rect: await measure() }))
  )
  return areas.filter((area): area is MeasuredArea => !!area.rect && area.rect.height > 0)
}

export function findDropArea(areas: MeasuredArea[], x: number, y: number) {
  return areas.find(
    ({ rect }) =>
      x >= rect.x && x <= rect.x + rect.width && y >= rect.y && y <= rect.y + rect.height
  )
}
