import { MText } from "../reusables/MText"
import { Button } from "../reusables/Button"
import { useI18n } from "@/lib/i18n"

interface OpenRecordDirButtonInnerProps {
  openRecordDir: () => void
}

export default function OpenRecordDirButtonInner({
  openRecordDir,
}: OpenRecordDirButtonInnerProps) {
  const { t } = useI18n()
  return (
    <Button variant="ghost" size="lg" onPress={openRecordDir}>
      <MText>{t("settings.openRecordDir")}</MText>
    </Button>
  )
}
