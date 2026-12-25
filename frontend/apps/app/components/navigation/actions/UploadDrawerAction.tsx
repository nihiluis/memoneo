import { Upload } from "lucide-react-native"

import { DrawerAction } from "../DrawerAction"

type UploadDrawerActionProps = {
  disabled: boolean
  onPress: () => void
}

export function UploadDrawerAction({ disabled, onPress }: UploadDrawerActionProps) {
  return (
    <DrawerAction
      disabled={disabled}
      icon={<Upload size={18} color="#8b8b97" />}
      label="Upload"
      onPress={onPress}
    />
  )
}
