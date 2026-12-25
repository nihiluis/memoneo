import { RefreshCw } from "lucide-react-native"

import { DrawerAction } from "../DrawerAction"

type SyncDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function SyncDrawerAction({ disabled, onPress }: SyncDrawerActionProps) {
  return (
    <DrawerAction
      disabled={disabled}
      icon={<RefreshCw size={18} color="#8b8b97" />}
      label="Sync"
      onPress={onPress}
    />
  )
}
