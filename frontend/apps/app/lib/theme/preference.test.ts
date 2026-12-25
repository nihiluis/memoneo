import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

const storage = new Map<string, string>()

vi.mock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: vi.fn(async (key: string) => storage.get(key) ?? null),
    setItem: vi.fn(async (key: string, value: string) => {
      storage.set(key, value)
    }),
  },
}))

const setThemeMock = vi.fn()
vi.mock("uniwind", () => ({
  Uniwind: {
    setTheme: setThemeMock,
  },
}))

const { isThemePreference, loadThemePreference, saveThemePreference } =
  await import("./preference")

describe("theme preference", () => {
  beforeEach(() => {
    storage.clear()
    setThemeMock.mockClear()
  })

  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it("validates supported theme preferences", () => {
    expect(isThemePreference("light")).toBe(true)
    expect(isThemePreference("dark")).toBe(true)
    expect(isThemePreference("system")).toBe(true)
    expect(isThemePreference("sepia")).toBe(false)
    expect(isThemePreference(null)).toBe(false)
  })

  it("saves and restores theme preference via AsyncStorage", async () => {
    saveThemePreference("dark")
    expect(setThemeMock).toHaveBeenCalledWith("dark")

    setThemeMock.mockClear()
    const loaded = await loadThemePreference()
    expect(loaded).toBe("dark")
    expect(setThemeMock).toHaveBeenCalledWith("dark")
  })

  it("falls back to system when stored value is missing or invalid", async () => {
    storage.set("memoneo.theme", "invalid")
    const loaded = await loadThemePreference()
    expect(loaded).toBe("system")
    expect(setThemeMock).toHaveBeenCalledWith("system")
  })

  it("uses localStorage when available", async () => {
    const webStorage = new Map<string, string>()
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => webStorage.get(key) ?? null,
        setItem: (key: string, value: string) => {
          webStorage.set(key, value)
        },
      },
    })

    saveThemePreference("light")
    expect(webStorage.get("memoneo.theme")).toBe("light")
    expect(setThemeMock).toHaveBeenCalledWith("light")

    setThemeMock.mockClear()
    const loaded = await loadThemePreference()
    expect(loaded).toBe("light")
    expect(setThemeMock).toHaveBeenCalledWith("light")
  })
})
