import { Check } from "lucide-react-native"
import { Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import {
  LOCALE_NAMES,
  SUPPORTED_LOCALES,
  detectSystemLocale,
  useI18n,
  type LanguagePreference,
} from "@/lib/i18n"

export function LanguageSettings() {
  const { t, preference, setPreference } = useI18n()
  const systemLocaleName = LOCALE_NAMES[detectSystemLocale()]

  const options: { value: LanguagePreference; label: string }[] = [
    {
      value: "system",
      label: t("settings.languageSystemWithLocale", { language: systemLocaleName }),
    },
    ...SUPPORTED_LOCALES.map(code => ({
      value: code,
      label: LOCALE_NAMES[code],
    })),
  ]

  return (
    <View className="mx-4 mt-3 rounded-md border border-border p-4">
      <MText accessibilityRole="header" className="mb-2 text-lg font-semibold">
        {t("settings.language")}
      </MText>
      <View accessibilityRole="radiogroup" className="gap-1">
        {options.map(option => {
          const selected = preference === option.value
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: selected }}
              className={`min-h-11 flex-row items-center justify-between rounded-md px-3 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer ${
                selected ? "bg-accent" : ""
              }`}
              onPress={() => setPreference(option.value)}
            >
              <MText className={selected ? "font-semibold" : ""}>
                {option.label}
              </MText>
              {selected && <Check size={18} color="#a1a1aa" />}
            </Pressable>
          )
        })}
      </View>
    </View>
  )
}
