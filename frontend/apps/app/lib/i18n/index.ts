import AsyncStorage from "@react-native-async-storage/async-storage"
import { atom, useAtom, useAtomValue } from "jotai"
import { useCallback } from "react"

import { de } from "./locales/de"
import { en, type TranslationKey, type Translations } from "./locales/en"
import { es } from "./locales/es"
import { fr } from "./locales/fr"

export const SUPPORTED_LOCALES = ["en", "de", "es", "fr"] as const
export type Locale = (typeof SUPPORTED_LOCALES)[number]
export type LanguagePreference = "system" | Locale

export const LOCALE_NAMES: Record<Locale, string> = {
  en: "English",
  de: "Deutsch",
  es: "Español",
  fr: "Français",
}

export const LOCALE_CATALOGS: Record<Locale, Translations> = {
  en,
  de,
  es,
  fr,
}

const STORAGE_KEY = "memoneo.language"

function hasLocalStorage() {
  return typeof window !== "undefined" && !!window.localStorage
}

export function isSupportedLocale(value: unknown): value is Locale {
  return typeof value === "string" && (SUPPORTED_LOCALES as readonly string[]).includes(value)
}

export function isLanguagePreference(value: unknown): value is LanguagePreference {
  return value === "system" || isSupportedLocale(value)
}

export function matchSupportedLocale(tag: string | undefined | null): Locale | null {
  if (!tag) return null
  const primary = tag.trim().toLowerCase().split(/[-_]/)[0]
  return isSupportedLocale(primary) ? primary : null
}

function getSystemLocaleTags(): string[] {
  const tags: string[] = []
  if (typeof navigator !== "undefined") {
    if (Array.isArray(navigator.languages)) {
      tags.push(...navigator.languages)
    }
    if (navigator.language) {
      tags.push(navigator.language)
    }
  }
  try {
    const resolved = Intl.DateTimeFormat().resolvedOptions().locale
    if (resolved) tags.push(resolved)
  } catch {
    // Ignore Intl errors in restricted runtimes
  }
  return tags
}

export function detectSystemLocale(): Locale {
  for (const tag of getSystemLocaleTags()) {
    const matched = matchSupportedLocale(tag)
    if (matched) return matched
  }
  return "en"
}

export function resolveLocale(preference: LanguagePreference): Locale {
  return preference === "system" ? detectSystemLocale() : preference
}

function readInitialPreference(): LanguagePreference {
  try {
    if (!hasLocalStorage()) return "system"
    const stored = window.localStorage.getItem(STORAGE_KEY)
    return isLanguagePreference(stored) ? stored : "system"
  } catch {
    return "system"
  }
}

let currentPreference: LanguagePreference = readInitialPreference()

function syncDocumentLang(locale: Locale) {
  if (typeof document !== "undefined" && document.documentElement) {
    document.documentElement.lang = locale
  }
}

syncDocumentLang(resolveLocale(currentPreference))

export function getLanguagePreference(): LanguagePreference {
  return currentPreference
}

export function getLocale(): Locale {
  return resolveLocale(currentPreference)
}

/**
 * Returns the locale tag to pass to Intl / toLocaleDateString / toLocaleString.
 * When using "system" and the runtime's primary locale matches our resolved locale,
 * returns `undefined` so regional formatting (e.g. en-GB vs en-US) is preserved.
 */
export function getIntlLocale(): string | undefined {
  if (currentPreference === "system") return undefined
  return currentPreference
}

const storedLanguagePreferenceAtom = atom<LanguagePreference>(currentPreference)

export const languagePreferenceAtom = atom(
  get => get(storedLanguagePreferenceAtom),
  (_get, set, next: LanguagePreference) => {
    currentPreference = next
    set(storedLanguagePreferenceAtom, next)
    syncDocumentLang(resolveLocale(next))
    try {
      if (hasLocalStorage()) {
        window.localStorage.setItem(STORAGE_KEY, next)
      } else {
        void AsyncStorage.setItem(STORAGE_KEY, next)
      }
    } catch {
      // Ignore storage errors
    }
  }
)

export const hydrateLanguagePreferenceAtom = atom(
  null,
  (_get, set, next: LanguagePreference) => {
    currentPreference = next
    set(storedLanguagePreferenceAtom, next)
    syncDocumentLang(resolveLocale(next))
  }
)

export const localeAtom = atom<Locale>(get => resolveLocale(get(languagePreferenceAtom)))

export async function loadLanguagePreference(): Promise<LanguagePreference> {
  try {
    if (hasLocalStorage()) {
      const stored = window.localStorage.getItem(STORAGE_KEY)
      currentPreference = isLanguagePreference(stored) ? stored : "system"
    } else {
      const stored = await AsyncStorage.getItem(STORAGE_KEY)
      currentPreference = isLanguagePreference(stored) ? stored : "system"
    }
  } catch {
    currentPreference = "system"
  }
  syncDocumentLang(resolveLocale(currentPreference))
  return currentPreference
}

export function setLanguagePreferenceSync(next: LanguagePreference) {
  currentPreference = next
  syncDocumentLang(resolveLocale(next))
}

export type TranslationParams = Record<string, string | number>

export function translate(
  locale: Locale,
  key: TranslationKey,
  params?: TranslationParams
): string {
  const template = LOCALE_CATALOGS[locale][key] ?? en[key]
  if (!params) return template
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    Object.prototype.hasOwnProperty.call(params, name) ? String(params[name]) : match
  )
}

export function t(key: TranslationKey, params?: TranslationParams): string {
  return translate(getLocale(), key, params)
}

export function useI18n() {
  const [preference, setPreference] = useAtom(languagePreferenceAtom)
  const locale = useAtomValue(localeAtom)
  const intlLocale = preference === "system" ? undefined : preference
  const boundT = useCallback(
    (key: TranslationKey, params?: TranslationParams) => translate(locale, key, params),
    [locale]
  )
  return {
    t: boundT,
    locale,
    intlLocale,
    preference,
    setPreference,
  }
}

export type { TranslationKey, Translations }
