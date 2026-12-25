import { useColorScheme } from "@/hooks/useColorScheme"

import { PALETTE } from "./palette"

export function usePalette() {
  return PALETTE[useColorScheme().isDarkColorScheme ? "dark" : "light"]
}
