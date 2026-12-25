import type { createStore } from "jotai"
import { Easing, type SharedValue, withSpring, withTiming } from "react-native-reanimated"

import type { DragController, DragStart } from "./dragContext"
import {
  BIN_TARGET,
  dragItemAtom,
  findDropArea,
  hoveredTargetAtom,
  landedTargetAtom,
  measureDropAreas,
  type MeasuredArea,
} from "./dragState"
import { BLOCK_HEIGHT, type BlockMotion } from "./HeldBlock"

const MAX_WIDTH = 300
/** A line is picked up by its small handle, which says nothing about its width. */
const MIN_WIDTH = { note: 160, line: 260, goal: 160 }
/** Holds the block above the pointer, so that it does not hide where it will land. */
const LIFT = { note: 46, line: 66, goal: 66 }
const MEASURE_INTERVAL_MS = 150

const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

export type HeldDrag = DragStart & { blockWidth: number }
type Drag = HeldDrag & { grabX: number; pointer: { x: number; y: number } }

type ControllerOptions = {
  store: ReturnType<typeof createStore>
  motion: BlockMotion
  /** Where the block follows to while it is held. */
  targetX: SharedValue<number>
  targetY: SharedValue<number>
  setFollowing: (isFollowing: boolean) => void
  setHeld: (drag: HeldDrag | null) => void
  isCalm: () => boolean
}

export function createDragController({
  store,
  motion: { x, y, tilt, scale, opacity, crumple },
  targetX,
  targetY,
  setFollowing,
  setHeld,
  isCalm,
}: ControllerOptions): DragController {
  let drag: Drag | null = null
  let areas: MeasuredArea[] = []
  let timer: ReturnType<typeof setInterval> | undefined

  function aim() {
    if (!drag) return
    targetX.set(drag.pointer.x - drag.grabX)
    targetY.set(drag.pointer.y - LIFT[drag.item.kind])
    const area = findDropArea(areas, drag.pointer.x, drag.pointer.y)
    store.set(hoveredTargetAtom, area?.id ?? null)
  }

  // Repeated while dragging, as areas appear, scroll and resize.
  async function measure() {
    const current = drag
    if (!current) return
    const measured = await measureDropAreas(current.item.kind)
    if (drag !== current) return
    areas = measured
    aim()
  }

  function letGo() {
    const current = drag
    drag = null
    clearInterval(timer)
    setFollowing(false)
    return current
  }

  function clear() {
    setHeld(null)
    store.set(dragItemAtom, null)
    store.set(hoveredTargetAtom, null)
  }

  async function putBack(current: Drag) {
    if (!isCalm()) {
      const spring = { mass: 1, stiffness: 420, damping: 30 }
      x.set(withSpring(current.x - current.offsetX, spring))
      y.set(withSpring(current.y - current.offsetY, spring))
      tilt.set(withSpring(0, spring))
      await wait(260)
    }
    clear()
  }

  async function land(current: Drag, { id, rect }: MeasuredArea) {
    const centerX = rect.x + rect.width / 2 - current.blockWidth / 2
    const centerY = rect.y + rect.height / 2 - BLOCK_HEIGHT / 2
    if (!isCalm()) {
      if (id === BIN_TARGET) {
        crumple.set(withTiming(1, { duration: 220, easing: Easing.steps(5) }))
        tilt.set(withTiming(-50, { duration: 220 }))
        await wait(230)
        tilt.set(withTiming(230, { duration: 440 }))
        x.set(withTiming(centerX, { duration: 440 }))
        y.set(withTiming(centerY - 70, { duration: 190, easing: Easing.out(Easing.quad) }))
        await wait(190)
        y.set(withTiming(centerY, { duration: 250, easing: Easing.in(Easing.quad) }))
        scale.set(withTiming(0.3, { duration: 250 }))
        await wait(250)
      } else {
        const drop = { duration: 200, easing: Easing.in(Easing.quad) }
        x.set(withTiming(centerX, drop))
        y.set(withTiming(centerY, drop))
        tilt.set(withTiming(0, drop))
        scale.set(withTiming(0.35, drop))
        opacity.set(withTiming(0.6, drop))
        await wait(200)
      }
    }
    // Waits for the change, so that the item does not flash up in its old place.
    try {
      await current.onDrop(id)
    } finally {
      clear()
      store.set(landedTargetAtom, { id, at: Date.now() })
    }
  }

  return {
    start(next) {
      if (drag || store.get(dragItemAtom)) return
      const blockWidth = Math.min(Math.max(next.width, MIN_WIDTH[next.item.kind]), MAX_WIDTH)
      const grabX = Math.min(Math.max(next.offsetX, 24), blockWidth - 30)
      drag = { ...next, blockWidth, grabX, pointer: { x: next.x, y: next.y } }
      areas = []
      x.set(next.x - next.offsetX)
      y.set(next.y - next.offsetY)
      tilt.set(0)
      opacity.set(1)
      crumple.set(0)
      scale.set(isCalm() ? 1 : 0.94)
      if (!isCalm()) scale.set(withSpring(1.04, { mass: 1, stiffness: 400, damping: 14 }))
      store.set(dragItemAtom, next.item)
      setHeld(drag)
      aim()
      setFollowing(true)
      void measure()
      timer = setInterval(() => void measure(), MEASURE_INTERVAL_MS)
    },
    move(pointerX, pointerY) {
      if (!drag) return
      drag.pointer = { x: pointerX, y: pointerY }
      aim()
    },
    end() {
      const current = letGo()
      if (!current) return
      const area = findDropArea(areas, current.pointer.x, current.pointer.y)
      void (area ? land(current, area) : putBack(current))
    },
    cancel() {
      const current = letGo()
      if (current) void putBack(current)
    },
  }
}
