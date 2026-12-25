import { Plus } from "lucide-react-native"

import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "../DrawerAction"
import { useCreateNoteDrawerMutation } from "./mutations"

type NewNoteDrawerActionProps = {
  folderId: string
}

export function NewNoteDrawerAction({ folderId }: NewNoteDrawerActionProps) {
  const { t } = useI18n()
  const createNoteMutation = useCreateNoteDrawerMutation()

  return (
    <DrawerAction
      prominent
      disabled={createNoteMutation.isPending}
      icon={<Plus size={18} color="#8b8b97" />}
      label={t("drawer.newNote")}
      onPress={() => createNoteMutation.mutate(folderId)}
    />
  )
}
