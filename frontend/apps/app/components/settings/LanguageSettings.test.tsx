import { afterEach, describe, expect, it, vi } from "vitest"

import { setLanguagePreferenceSync } from "@/lib/i18n"
import { testingLibrary } from "@/test/react-native-testing"

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async () => null),
    setItem: vi.fn(async () => undefined),
  },
}))

vi.doMock("lucide-react-native", () => ({
  Check: () => null,
}))

const { LanguageSettings } = await import("./LanguageSettings")
const { fireEvent, render } = testingLibrary

describe("LanguageSettings", () => {
  afterEach(() => {
    setLanguagePreferenceSync("system")
  })

  it("renders system default and all four supported languages and switches immediately", async () => {
    const result = await render(<LanguageSettings />)

    expect(result.getByText("Language")).toBeTruthy()
    expect(result.getByText("English")).toBeTruthy()
    expect(result.getByText("Deutsch")).toBeTruthy()
    expect(result.getByText("Español")).toBeTruthy()
    expect(result.getByText("Français")).toBeTruthy()

    await fireEvent.press(result.getByText("Deutsch"))
    expect(result.getByText("Sprache")).toBeTruthy()

    await fireEvent.press(result.getByText("Español"))
    expect(result.getByText("Idioma")).toBeTruthy()

    await fireEvent.press(result.getByText("Français"))
    expect(result.getByText("Langue")).toBeTruthy()

    await fireEvent.press(result.getByText("English"))
    expect(result.getByText("Language")).toBeTruthy()
  })
})
