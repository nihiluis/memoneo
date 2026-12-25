import { FolderPlus } from "lucide-react-native"

import { DrawerAction } from "../DrawerAction"
import { useCreateFolderDrawerMutation } from "./mutations"

type NewFolderDrawerActionProps = {
  folderId: string
}

export function NewFolderDrawerAction({ folderId }: NewFolderDrawerActionProps) {
  const createFolderMutation = useCreateFolderDrawerMutation()

  return (
    <DrawerAction
      iconOnly
      disabled={createFolderMutation.isPending}
      icon={<FolderPlus size={18} color="#8b8b97" />}
      label="New folder"
      onPress={() => createFolderMutation.mutate(folderId)}
    />
  )
}
