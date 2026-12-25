import { Download } from "lucide-react-native"

import { DrawerAction } from "../DrawerAction"

type DownloadDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function DownloadDrawerAction({ disabled, onPress }: DownloadDrawerActionProps) {
  return (
    <DrawerAction
      disabled={disabled}
      icon={<Download size={18} color="#8b8b97" />}
      label="Download"
      onPress={onPress}
    />
  )
}
