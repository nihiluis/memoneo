import { describe, expect, it, afterEach, vi } from "vitest"

import {
  LOCALE_CATALOGS,
  SUPPORTED_LOCALES,
  detectSystemLocale,
  getIntlLocale,
  getLocale,
  matchSupportedLocale,
  resolveLocale,
  setLanguagePreferenceSync,
  t,
  translate,
} from "./index"
import { en, type TranslationKey } from "./locales/en"

function extractPlaceholders(value: string): string[] {
  return [...value.matchAll(/\{(\w+)\}/g)].map(match => match[1]).sort()
}

describe("i18n", () => {
  afterEach(() => {
    setLanguagePreferenceSync("system")
    vi.restoreAllMocks()
  })

  it("matches supported language tags case-insensitively and ignores regions", () => {
    expect(matchSupportedLocale("en-US")).toBe("en")
    expect(matchSupportedLocale("de_DE")).toBe("de")
    expect(matchSupportedLocale("ES-mx")).toBe("es")
    expect(matchSupportedLocale("fr-CA")).toBe("fr")
    expect(matchSupportedLocale("ja-JP")).toBeNull()
    expect(matchSupportedLocale("")).toBeNull()
    expect(matchSupportedLocale(undefined)).toBeNull()
  })

  it("detects the first supported locale from navigator.languages or falls back to en", () => {
    vi.stubGlobal("navigator", { languages: ["ja-JP", "de-AT", "fr-FR"], language: "ja-JP" })
    expect(detectSystemLocale()).toBe("de")

    vi.stubGlobal("navigator", { languages: ["pt-BR"], language: "pt-BR" })
    vi.spyOn(Intl, "DateTimeFormat").mockReturnValue({
      resolvedOptions: () => ({ locale: "ja-JP" }),
    } as Intl.DateTimeFormat)
    expect(detectSystemLocale()).toBe("en")
    vi.unstubAllGlobals()
  })

  it("resolves explicit preference over system locale and updates Intl locale", () => {
    setLanguagePreferenceSync("fr")
    expect(resolveLocale("fr")).toBe("fr")
    expect(getLocale()).toBe("fr")
    expect(getIntlLocale()).toBe("fr")

    setLanguagePreferenceSync("system")
    expect(getIntlLocale()).toBeUndefined()
  })

  it("interpolates named parameters", () => {
    expect(translate("en", "transfer.summary", { total: 5, selected: 2 })).toBe(
      "5 notes · 2 selected"
    )
    expect(translate("de", "transfer.summary", { total: 5, selected: 2 })).toBe(
      "5 Notizen · 2 ausgewählt"
    )
    expect(translate("es", "transfer.summary", { total: 5, selected: 2 })).toBe(
      "5 notas · 2 seleccionadas"
    )
    expect(translate("fr", "transfer.summary", { total: 5, selected: 2 })).toBe(
      "5 notes · 2 sélectionnées"
    )
  })

  it("uses current locale via standalone t()", () => {
    setLanguagePreferenceSync("de")
    expect(t("settings.title")).toBe("Einstellungen")
    setLanguagePreferenceSync("es")
    expect(t("settings.title")).toBe("Ajustes")
    setLanguagePreferenceSync("fr")
    expect(t("settings.title")).toBe("Paramètres")
  })

  it("keeps all locale catalogs complete with matching placeholders and non-empty strings", () => {
    const enKeys = Object.keys(en).sort() as TranslationKey[]

    for (const locale of SUPPORTED_LOCALES) {
      const catalog = LOCALE_CATALOGS[locale]
      expect(Object.keys(catalog).sort()).toEqual(enKeys)

      for (const key of enKeys) {
        const value = catalog[key]
        expect(value.trim().length, `${locale}.${key} should not be empty`).toBeGreaterThan(0)
        expect(
          extractPlaceholders(value),
          `${locale}.${key} placeholders should match en.${key}`
        ).toEqual(extractPlaceholders(en[key]))
      }
    }
  })
})
