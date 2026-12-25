import { beforeEach, describe, expect, it, vi } from "vitest"

import { testingLibrary } from "@/test/react-native-testing"

let currentScheme: "light" | "dark" = "light"
const setColorSchemeMock = vi.fn((next: "light" | "dark" | "system") => {
  if (next === "light" || next === "dark") {
    currentScheme = next
  }
})

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
  },
}))

vi.mock("@/hooks/useColorScheme", () => ({
  useColorScheme: () => ({
    colorScheme: currentScheme,
    isDarkColorScheme: currentScheme === "dark",
    setColorScheme: setColorSchemeMock,
    toggleColorScheme: () =>
      setColorSchemeMock(currentScheme === "dark" ? "light" : "dark"),
  }),
}))

const { DarkModeSettings } = await import("./DarkModeSettings")
const { fireEvent, render } = testingLibrary

describe("DarkModeSettings", () => {
  beforeEach(() => {
    currentScheme = "light"
    setColorSchemeMock.mockClear()
  })

  it("reflects light mode and switches to dark mode when toggled on", async () => {
    const result = await render(<DarkModeSettings />)
    const toggle = result.getByLabelText("Dark mode")

    expect(toggle.props.value).toBe(false)

    await fireEvent(toggle, "valueChange", true)
    expect(setColorSchemeMock).toHaveBeenCalledWith("dark")
  })

  it("reflects dark mode and switches to light mode when toggled off", async () => {
    currentScheme = "dark"
    const result = await render(<DarkModeSettings />)
    const toggle = result.getByLabelText("Dark mode")

    expect(toggle.props.value).toBe(true)

    await fireEvent(toggle, "valueChange", false)
    expect(setColorSchemeMock).toHaveBeenCalledWith("light")
  })
})
