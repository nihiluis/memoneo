import { describe, expect, it } from "vitest"

import { insertDictation } from "./markdownEdit"

describe("insertDictation", () => {
  it("inserts into an empty note", () => {
    expect(insertDictation("", { start: 0, end: 0 }, "Hello there")).toEqual({
      body: "Hello there",
      selection: { start: 11, end: 11 },
      inserted: "Hello there",
    })
  })

  it("separates the text from the words around the cursor", () => {
    const result = insertDictation("onetwo", { start: 3, end: 3 }, "and")
    expect(result.body).toBe("one and two")
    expect(result.selection).toEqual({ start: 8, end: 8 })
    expect(result.inserted).toBe(" and ")
  })

  it("adds no space next to existing whitespace", () => {
    expect(insertDictation("one \ntwo", { start: 4, end: 4 }, "x").body).toBe(
      "one x\ntwo"
    )
  })

  it("replaces the selection", () => {
    expect(insertDictation("a bad b", { start: 2, end: 5 }, "good").body).toBe(
      "a good b"
    )
  })
})
