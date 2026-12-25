import type { Note } from "@memoneo/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { Platform } from "../../test/mocks/react-native"
import type { MockGesture } from "../../test/mocks/react-native-gesture-handler"
import { testingLibrary } from "../../test/react-native-testing"

import { DragContext } from "./dragContext"
import { usePickUp } from "./usePickUp"

const controller = { start: vi.fn(), move: vi.fn(), end: vi.fn(), cancel: vi.fn() }
const onHold = vi.fn()
const event = (translationX = 0) => ({ absoluteX: 20 + translationX, absoluteY: 30, x: 5, y: 6, translationX, translationY: 0 })

async function renderPickUp() {
  let pickUp!: ReturnType<typeof usePickUp>
  function Probe() {
    pickUp = usePickUp({
      describe: () => ({ item: { kind: "note", note: {} as Note, label: "Note", color: "blue" }, onDrop: vi.fn() }),
      onHold,
    })
    return null
  }
  await testingLibrary.render(<DragContext.Provider value={controller}><Probe /></DragContext.Provider>)
  return { ...pickUp, gesture: pickUp.gesture as unknown as MockGesture }
}

describe("usePickUp", () => {
  beforeEach(() => {
    vi.clearAllMocks()
    Platform.OS = "android"
  })

  it("opens the options when held without moving", async () => {
    const { gesture } = await renderPickUp()
    expect(gesture.config.activateAfterLongPress).toBeGreaterThan(0)
    gesture.handlers.onStart(event())
    gesture.handlers.onUpdate(event(3))
    gesture.handlers.onFinalize(event(3), true)
    expect(controller.cancel).toHaveBeenCalledOnce()
    expect(controller.end).not.toHaveBeenCalled()
    expect(onHold).toHaveBeenCalledOnce()
  })

  it("drops after moving, and marks the click that follows", async () => {
    const { gesture, wasDragged } = await renderPickUp()
    expect(wasDragged()).toBe(false)
    gesture.handlers.onStart(event())
    gesture.handlers.onUpdate(event(40))
    gesture.handlers.onFinalize(event(40), true)
    expect(controller.move).toHaveBeenCalledWith(60, 30)
    expect(controller.end).toHaveBeenCalledOnce()
    expect(onHold).not.toHaveBeenCalled()
    expect(wasDragged()).toBe(true)
  })

  it("puts the item back when the gesture is interrupted", async () => {
    const { gesture } = await renderPickUp()
    gesture.handlers.onStart(event())
    gesture.handlers.onUpdate(event(40))
    gesture.handlers.onFinalize(event(40), false)
    expect(controller.cancel).toHaveBeenCalledOnce()
    expect(controller.end).not.toHaveBeenCalled()
    expect(onHold).not.toHaveBeenCalled()
  })
})
