import { useCallback } from "react"
import { useUniwind } from "uniwind"

import {
  saveThemePreference,
  type ThemePreference,
} from "@/lib/theme/preference"

export function useColorScheme() {
  const { theme } = useUniwind()
  const colorScheme = theme === "light" ? "light" : "dark"
  const setColorScheme = useCallback((value: ThemePreference) => {
    saveThemePreference(value)
  }, [])
  const toggleColorScheme = useCallback(() => {
    saveThemePreference(colorScheme === "dark" ? "light" : "dark")
  }, [colorScheme])

  return {
    colorScheme,
    isDarkColorScheme: colorScheme === "dark",
    setColorScheme,
    toggleColorScheme,
  }
}
