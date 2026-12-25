import { AlertCircle, CloudCheck, Search } from "lucide-react-native"
import { ActivityIndicator, View } from "react-native"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"

export function TransferListState({
  loading,
  error,
  signedIn,
  searching,
  retry,
}: {
  loading: boolean
  error: boolean
  signedIn: boolean
  searching: boolean
  retry: () => void
}) {
  const { t } = useI18n()
  const Icon = error ? AlertCircle : searching ? Search : CloudCheck
  return (
    <View className="flex-1 items-center justify-center gap-3 px-6 py-16">
      {loading ? (
        <ActivityIndicator accessibilityLabel={t("transfer.loadingNotes")} />
      ) : (
        <Icon
          size={30}
          color={error ? "#f87171" : "#71717a"}
          strokeWidth={1.5}
        />
      )}
      <MText className="text-lg font-semibold text-center">
        {!signedIn
          ? t("transfer.signedOutHeading")
          : loading
          ? t("transfer.loadingHeading")
          : error
          ? t("transfer.errorHeading")
          : searching
          ? t("transfer.noResultsHeading")
          : t("transfer.emptyHeading")}
      </MText>
      <MText className="max-w-sm text-center text-sm leading-6 text-muted-foreground">
        {!signedIn
          ? t("transfer.signedOutDescription")
          : error
          ? t("transfer.errorDescription")
          : loading
          ? t("transfer.loadingDescription")
          : searching
          ? t("transfer.noResultsDescription")
          : t("transfer.emptyDescription")}
      </MText>
      {error && (
        <Button variant="outline" className="mt-2" onPress={retry}>
          <MText>{t("common.tryAgain")}</MText>
        </Button>
      )}
    </View>
  )
}
