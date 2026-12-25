import { useRouter } from "expo-router"
import { View } from "react-native"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

export function WebFileActions() {
  const { t } = useI18n()
  const router = useRouter()

  return (
    <View className="px-3">
      <Button variant="ghost" onPress={() => router.push("/records")}>
        <MText className="text-sm text-muted-foreground">{t("drawer.voiceRecordings")}</MText>
      </Button>
    </View>
  )
}
