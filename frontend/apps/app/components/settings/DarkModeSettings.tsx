import { Switch, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { useColorScheme } from "@/hooks/useColorScheme"
import { useI18n } from "@/lib/i18n"

export function DarkModeSettings() {
  const { t } = useI18n()
  const { isDarkColorScheme, setColorScheme } = useColorScheme()

  return (
    <View className="mx-4 mt-3 min-h-14 flex-row items-center justify-between gap-4 rounded-md border border-border p-4">
      <MText className="flex-1 text-lg font-semibold">
        {t("settings.darkMode")}
      </MText>
      <Switch
        accessibilityLabel={t("settings.darkMode")}
        onValueChange={dark => setColorScheme(dark ? "dark" : "light")}
        trackColor={{ false: "#8b8b9766", true: "#1f8549" }}
        value={isDarkColorScheme}
      />
    </View>
  )
}
