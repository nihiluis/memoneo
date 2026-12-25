import { describe, expect, it } from "vitest"

import { getDropDays, getLineTodoTitle } from "./lineTodo"

describe("line to-dos", () => {
  it.each([
    ["Book a table", "Book a table"],
    ["- [ ] Call **Mara**", "Call Mara"],
    ["## Do not forget", "Do not forget"],
    ["> 1. Read [this](https://example.com)", "Read this"],
    ["* buy *red* lentils", "buy red lentils"],
    ["rename snake_case_name", "rename snake_case_name"],
    ["2026 goals", "2026 goals"],
    ["- ", ""],
  ])("turns %j into %j", (line, title) => {
    expect(getLineTodoTitle(line)).toBe(title)
  })

  it("offers three different days, also on a Sunday", () => {
    // 2026-12-27 is a Sunday, so the next day is also next week's Monday.
    expect(getDropDays("2026-12-25").map(({ day }) => day)).toEqual(["2026-12-25", "2026-12-26", "2026-12-28"])
    expect(new Set(getDropDays("2026-12-27").map(({ day }) => day)).size).toBe(3)
  })
})
