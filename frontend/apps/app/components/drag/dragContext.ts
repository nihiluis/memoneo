import { createContext, useContext } from "react"

import type { DragItem } from "./dragState"

export type DragStart = {
  item: DragItem
  /** Pointer position in the window. */
  x: number
  y: number
  /** Where the pointer is inside the picked up element, and how wide that is. */
  offsetX: number
  offsetY: number
  width: number
  onDrop: (targetId: string) => void | Promise<void>
}

export type DragController = {
  start: (drag: DragStart) => void
  move: (x: number, y: number) => void
  /** Drops the item, or puts it back when there is nothing below it. */
  end: () => void
  cancel: () => void
}

const noDrag: DragController = { start() {}, move() {}, end() {}, cancel() {} }

export const DragContext = createContext<DragController>(noDrag)

export function useDragController() {
  return useContext(DragContext)
}
