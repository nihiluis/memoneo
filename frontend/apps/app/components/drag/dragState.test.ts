import { afterEach, describe, expect, it } from "vitest"

import { findDropArea, measureDropAreas, registerDropArea, type DropArea } from "./dragState"

const cleanups: (() => void)[] = []
const add = (id: string, accepts: DropArea["accepts"], y: number, height = 40) =>
  cleanups.push(
    registerDropArea({ id, accepts, measure: async () => ({ x: 0, y, width: 100, height }) })
  )

afterEach(() => cleanups.splice(0).forEach(cleanup => cleanup()))

describe("drop areas", () => {
  it("finds the area under the pointer among those for the held kind", async () => {
    add("folder:A", "note", 0)
    add("folder:B", "note", 40)
    add("day:2026-01-01", "line", 0)
    const areas = await measureDropAreas("note")
    expect(findDropArea(areas, 50, 60)?.id).toBe("folder:B")
    expect(findDropArea(areas, 150, 60)).toBeUndefined()
    expect(findDropArea(await measureDropAreas("line"), 50, 10)?.id).toBe("day:2026-01-01")
  })

  it("ignores hidden and removed areas", async () => {
    add("folder:hidden", "note", 0, 0)
    registerDropArea({ id: "folder:gone", accepts: "note", measure: async () => null })()
    expect(await measureDropAreas("note")).toEqual([])
  })
})
