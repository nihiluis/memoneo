import { View } from "react-native"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

export default function NotFoundScreen() {
  const { t } = useI18n()
  return (
    <View className="flex-1 items-center justify-center bg-background p-4">
      <MText className="text-red-500">{t("common.notFound")}</MText>
    </View>
  )
}
