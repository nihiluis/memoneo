import { Download } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "../DrawerAction"

type DownloadDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function DownloadDrawerAction({ disabled, onPress }: DownloadDrawerActionProps) {
  const { t } = useI18n()
  return (
    <DrawerAction
      disabled={disabled}
      icon={<Download size={18} color="#8b8b97" />}
      label={t("drawer.download")}
      onPress={onPress}
    />
  )
}
