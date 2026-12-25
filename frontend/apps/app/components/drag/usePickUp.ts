import { useEffect, useMemo, useState } from "react"
import { Platform } from "react-native"
import { Gesture } from "react-native-gesture-handler"

import { useDragController, type DragController, type DragStart } from "./dragContext"

const HOLD_MS = 280

function needsHold() {
  // With a finger, moving right away has to keep scrolling the list.
  return Platform.OS !== "web" || window.matchMedia("(pointer: coarse)").matches
}

type PickUpOptions = {
  describe: () => Pick<DragStart, "item" | "onDrop"> | null
  /** Held without moving, then let go. Only with a finger. */
  onHold?: () => void
}

type PanEvent = Record<"x" | "y" | "absoluteX" | "absoluteY" | "translationX" | "translationY", number>

/** Turns one gesture into a drag. Kept outside of React, as nothing here is drawn. */
class PickUp {
  private width = 0
  private draggedAt = 0
  private active = false
  private moved = false
  private hold = needsHold()

  constructor(
    private controller: DragController,
    private options: PickUpOptions
  ) {}

  setOptions(options: PickUpOptions) {
    this.options = options
  }

  onLayout = (event: { nativeEvent: { layout: { width: number } } }) => {
    this.width = event.nativeEvent.layout.width
  }

  /** Tells the click that ends a drag apart from a real one. */
  wasDragged = () => Date.now() - this.draggedAt < 250

  // These are passed on by name. The Reanimated compiler copies the variables of
  // inline gesture callbacks, which would lose the state between them.
  private onStart = (event: PanEvent) => {
    const drag = this.options.describe()
    if (!drag) return
    this.active = true
    this.moved = !this.hold
    this.controller.start({
      ...drag,
      x: event.absoluteX,
      y: event.absoluteY,
      offsetX: event.x,
      offsetY: event.y,
      width: this.width,
    })
  }

  private onUpdate = (event: PanEvent) => {
    if (!this.active) return
    if (Math.hypot(event.translationX, event.translationY) > 8) this.moved = true
    this.controller.move(event.absoluteX, event.absoluteY)
  }

  private onFinalize = (_event: unknown, success: boolean) => {
    if (!this.active) return
    this.active = false
    this.draggedAt = Date.now()
    if (success && this.moved) return this.controller.end()
    this.controller.cancel()
    if (success) this.options.onHold?.()
  }

  createGesture() {
    const pan = Gesture.Pan()
      .runOnJS(true)
      .maxPointers(1)
      .onStart(this.onStart)
      .onUpdate(this.onUpdate)
      .onFinalize(this.onFinalize)
    return this.hold ? pan.activateAfterLongPress(HOLD_MS) : pan.minDistance(5)
  }
}

/** Picks an element up: dragging with a mouse, or holding and then moving with a finger. */
export function usePickUp(options: PickUpOptions) {
  const controller = useDragController()
  const [pickUp] = useState(() => new PickUp(controller, options))
  useEffect(() => pickUp.setOptions(options))
  const gesture = useMemo(() => pickUp.createGesture(), [pickUp])
  return { gesture, onLayout: pickUp.onLayout, wasDragged: pickUp.wasDragged }
}
