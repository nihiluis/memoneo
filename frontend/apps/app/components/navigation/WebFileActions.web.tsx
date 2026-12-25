import { useRouter } from "expo-router"
import { View } from "react-native"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"

export function WebFileActions() {
  const router = useRouter()

  return (
    <View className="px-3">
      <Button variant="ghost" onPress={() => router.push("/records")}>
        <MText className="text-sm text-muted-foreground">Voice recordings</MText>
      </Button>
    </View>
  )
}
