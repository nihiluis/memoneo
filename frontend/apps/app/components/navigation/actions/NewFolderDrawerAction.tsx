import { FolderPlus } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "../DrawerAction"
import { useCreateFolderDrawerMutation } from "./mutations"

type NewFolderDrawerActionProps = {
  folderId: string
}

export function NewFolderDrawerAction({ folderId }: NewFolderDrawerActionProps) {
  const { t } = useI18n()
  const createFolderMutation = useCreateFolderDrawerMutation()

  return (
    <DrawerAction
      iconOnly
      disabled={createFolderMutation.isPending}
      icon={<FolderPlus size={18} color="#8b8b97" />}
      label={t("drawer.newFolder")}
      onPress={() => createFolderMutation.mutate(folderId)}
    />
  )
}
