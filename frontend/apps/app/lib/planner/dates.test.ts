import { describe, expect, it } from "vitest"

import { addDays, formatDueDate, getMonthWeeks, getNextMonday, toDay } from "./dates"

describe("planner dates", () => {
  it("uses the local day and moves across months, years and leap days", () => {
    expect(toDay(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05")
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01")
    expect(addDays("2028-03-01", -1)).toBe("2028-02-29")
  })

  it("finds the Monday after a day", () => {
    expect(getNextMonday("2026-12-25")).toBe("2026-12-28")
    expect(getNextMonday("2026-12-27")).toBe("2026-12-28")
    expect(getNextMonday("2026-12-28")).toBe("2027-01-04")
  })

  it("names nearby days and adds the year only when it differs", () => {
    const today = "2026-12-25"
    expect(formatDueDate(today, today)).toBe("Today")
    expect(formatDueDate("2026-12-26", today)).toBe("Tomorrow")
    expect(formatDueDate("2026-12-24", today)).toBe("Yesterday")
    expect(formatDueDate("2026-12-31", today)).toBe(
      new Date(2026, 11, 31).toLocaleDateString(undefined, { weekday: "long" })
    )
    expect(formatDueDate("2026-12-01", today)).not.toContain("2026")
    expect(formatDueDate("2027-01-01", today)).toContain("2027")
  })

  it("lays out months in weeks from Monday", () => {
    const weeks = getMonthWeeks(2026, 1)
    expect(weeks).toHaveLength(5)
    expect(weeks[0]).toEqual([null, null, null, null, null, null, "2026-02-01"])
    expect(weeks[4]).toEqual(["2026-02-23", "2026-02-24", "2026-02-25", "2026-02-26", "2026-02-27", "2026-02-28", null])
    expect(getMonthWeeks(2027, 1)).toHaveLength(4)
  })
})
