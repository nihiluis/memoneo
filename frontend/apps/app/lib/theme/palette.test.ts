import { describe, expect, it } from "vitest"

import { getFolderColor, PALETTE } from "./palette"

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map(start => {
    const value = parseInt(hex.slice(start, start + 2), 16) / 255
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe("palette", () => {
  it("shares a color within a top folder and keeps loose notes green", () => {
    expect(getFolderColor("Travel/Lisbon")).toBe(getFolderColor("Travel"))
    expect(getFolderColor("")).toBe("green")
  })

  it("keeps white text on blocks and colored text on tints readable", () => {
    for (const theme of Object.values(PALETTE)) {
      for (const color of Object.values(theme)) {
        // Block labels are bold; everything else needs the usual 4.5.
        expect(contrast("#ffffff", color.solid)).toBeGreaterThan(3.8)
        expect(contrast(color.text, color.tint)).toBeGreaterThan(4.5)
      }
    }
  })
})
