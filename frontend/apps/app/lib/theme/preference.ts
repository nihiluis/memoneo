import AsyncStorage from "@react-native-async-storage/async-storage"
import { Uniwind } from "uniwind"

export type ThemePreference = "light" | "dark" | "system"

const STORAGE_KEY = "memoneo.theme"

function hasLocalStorage() {
  return typeof window !== "undefined" && !!window.localStorage
}

export function isThemePreference(value: unknown): value is ThemePreference {
  return value === "light" || value === "dark" || value === "system"
}

function syncDocumentColorScheme(preference: ThemePreference) {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.style.colorScheme =
      preference === "system" ? "" : preference
  }
}

export function applyThemePreference(preference: ThemePreference) {
  Uniwind.setTheme(preference)
  syncDocumentColorScheme(preference)
}

export function saveThemePreference(preference: ThemePreference) {
  applyThemePreference(preference)
  try {
    if (hasLocalStorage()) {
      window.localStorage.setItem(STORAGE_KEY, preference)
    } else {
      void AsyncStorage.setItem(STORAGE_KEY, preference)
    }
  } catch {
    // Ignore storage errors
  }
}

export async function loadThemePreference(): Promise<ThemePreference> {
  let preference: ThemePreference = "system"
  try {
    const stored = hasLocalStorage()
      ? window.localStorage.getItem(STORAGE_KEY)
      : await AsyncStorage.getItem(STORAGE_KEY)
    if (isThemePreference(stored)) {
      preference = stored
    }
  } catch {
    preference = "system"
  }
  applyThemePreference(preference)
  return preference
}
