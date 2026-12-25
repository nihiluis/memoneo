import { RefreshCw } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "../DrawerAction"

type SyncDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function SyncDrawerAction({ disabled, onPress }: SyncDrawerActionProps) {
  const { t } = useI18n()
  return (
    <DrawerAction
      disabled={disabled}
      icon={<RefreshCw size={18} color="#8b8b97" />}
      label={t("drawer.sync")}
      onPress={onPress}
    />
  )
}
