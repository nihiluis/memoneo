import { getDirectorySegments } from "@/lib/notes/pathTree"

export type PaletteName = "blue" | "orange" | "violet" | "pink" | "teal" | "green" | "red"

export type PaletteColor = {
  /** Fill of a raised block, dark enough for white text. */
  solid: string
  /** Side of a raised block. */
  edge: string
  /** Quiet background behind related content. */
  tint: string
  /** Text on `tint` or on a plain background. */
  text: string
}

export const PALETTE: Record<"light" | "dark", Record<PaletteName, PaletteColor>> = {
  light: {
    blue: { solid: "#1b7fd6", edge: "#0f5290", tint: "#deedfb", text: "#175b98" },
    orange: { solid: "#d6541f", edge: "#8f3511", tint: "#fbe6dd", text: "#973c17" },
    violet: { solid: "#8a4fe0", edge: "#5b319a", tint: "#eee5fb", text: "#63389f" },
    pink: { solid: "#d13a7e", edge: "#8c2253", tint: "#fae1ec", text: "#95285a" },
    teal: { solid: "#0f8289", edge: "#08565b", tint: "#d8eff0", text: "#0c6065" },
    green: { solid: "#1f8549", edge: "#125730", tint: "#dcf0e4", text: "#196339" },
    red: { solid: "#d6373d", edge: "#8f2025", tint: "#fbe1e2", text: "#9c272c" },
  },
  dark: {
    blue: { solid: "#2284d9", edge: "#125690", tint: "#22303f", text: "#8cc4f7" },
    orange: { solid: "#d85a26", edge: "#8f3815", tint: "#3b2a25", text: "#f6a98a" },
    violet: { solid: "#8f5ae2", edge: "#5e389b", tint: "#302a40", text: "#c5a8f8" },
    pink: { solid: "#d24585", edge: "#8c2857", tint: "#3a2632", text: "#f3a0c4" },
    teal: { solid: "#168890", edge: "#0b595f", tint: "#1f3335", text: "#7fd0d6" },
    green: { solid: "#258c50", edge: "#155c33", tint: "#213329", text: "#88d3a7" },
    red: { solid: "#d9444a", edge: "#92282d", tint: "#3b2628", text: "#f5a3a6" },
  },
}

const FOLDER_COLORS: PaletteName[] = ["blue", "orange", "violet", "pink", "teal"]

/**
 * Notes outside folders are green. A folder's color comes from its name, so it
 * is the same on every device, and subfolders share their top folder's color.
 */
export function getFolderColor(path: string): PaletteName {
  const [topFolder] = getDirectorySegments(path)
  if (!topFolder) return "green"
  let hash = 0
  for (const character of topFolder) hash = (hash * 31 + character.codePointAt(0)!) >>> 0
  return FOLDER_COLORS[hash % FOLDER_COLORS.length]
}
