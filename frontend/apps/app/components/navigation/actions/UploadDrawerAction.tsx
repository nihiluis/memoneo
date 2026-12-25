import { Upload } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "../DrawerAction"

type UploadDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function UploadDrawerAction({ disabled, onPress }: UploadDrawerActionProps) {
  const { t } = useI18n()
  return (
    <DrawerAction
      disabled={disabled}
      icon={<Upload size={18} color="#8b8b97" />}
      label={t("drawer.upload")}
      onPress={onPress}
    />
  )
}
