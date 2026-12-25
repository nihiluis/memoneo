import type { Note } from "@memoneo/shared"
import { createStore } from "jotai"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { useSharedValue } from "react-native-reanimated"

vi.mock("./HeldBlock", () => ({ BLOCK_HEIGHT: 50 }))
const { createDragController } = await import("./dragController")
const { BIN_TARGET, dragItemAtom, hoveredTargetAtom, landedTargetAtom, registerDropArea } = await import("./dragState")

const value = useSharedValue
const item = { kind: "note", note: { id: "n" } as Note, label: "Note", color: "blue" } as const

function setup(calm = false) {
  const store = createStore()
  const setHeld = vi.fn()
  const onDrop = vi.fn(async (_id: string) => {})
  const controller = createDragController({
    store,
    motion: { x: value(0), y: value(0), tilt: value(0), scale: value(1), opacity: value(1), crumple: value(0) },
    targetX: value(0),
    targetY: value(0),
    setFollowing: vi.fn(),
    setHeld,
    isCalm: () => calm,
  })
  const start = () => controller.start({ item, x: 10, y: 10, offsetX: 5, offsetY: 5, width: 200, onDrop })
  return { store, setHeld, onDrop, controller, start }
}

let removeAreas: (() => void)[]
beforeEach(() => {
  vi.useFakeTimers()
  removeAreas = [
    registerDropArea({ id: "folder:A", accepts: "note", measure: async () => ({ x: 0, y: 100, width: 100, height: 40 }) }),
    registerDropArea({ id: BIN_TARGET, accepts: "note", measure: async () => ({ x: 0, y: 200, width: 100, height: 40 }) }),
  ]
})
afterEach(() => {
  removeAreas.forEach(remove => remove())
  vi.useRealTimers()
})

describe("drag controller", () => {
  it.each([["folder:A", 120], [BIN_TARGET, 220]])("drops on %s once and lets go", async (id, y) => {
    const { store, setHeld, onDrop, controller, start } = setup()
    start()
    await vi.advanceTimersByTimeAsync(0)
    controller.move(50, y)
    expect(store.get(hoveredTargetAtom)).toBe(id)
    controller.end()
    controller.end()
    await vi.runAllTimersAsync()
    expect(onDrop.mock.calls).toEqual([[id]])
    expect(store.get(dragItemAtom)).toBeNull()
    expect(store.get(landedTargetAtom)?.id).toBe(id)
    expect(setHeld).toHaveBeenLastCalledWith(null)
  })

  it("puts the item back when dropped beside everything or cancelled", async () => {
    for (const finish of ["end", "cancel"] as const) {
      const { store, onDrop, controller, start } = setup()
      start()
      await vi.advanceTimersByTimeAsync(0)
      controller.move(50, finish === "end" ? 400 : 120)
      controller[finish]()
      await vi.runAllTimersAsync()
      expect(onDrop).not.toHaveBeenCalled()
      expect(store.get(dragItemAtom)).toBeNull()
    }
  })

  it("holds one item at a time, also while the last one is landing", async () => {
    const { setHeld, controller, start } = setup()
    start()
    await vi.advanceTimersByTimeAsync(0)
    controller.move(50, 120)
    controller.end()
    start()
    expect(setHeld).toHaveBeenCalledOnce()
    await vi.runAllTimersAsync()
    start()
    expect(setHeld).toHaveBeenCalledTimes(3)
    controller.cancel()
    await vi.runAllTimersAsync()
  })

  it("skips the animation when motion is reduced", async () => {
    const { onDrop, controller, start } = setup(true)
    start()
    await vi.advanceTimersByTimeAsync(0)
    controller.move(50, 120)
    controller.end()
    expect(onDrop).toHaveBeenCalledWith("folder:A")
    await vi.runAllTimersAsync()
  })
})
