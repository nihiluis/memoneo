import { Plus } from "lucide-react-native"

import { DrawerAction } from "../DrawerAction"
import { useCreateNoteDrawerMutation } from "./mutations"

type NewNoteDrawerActionProps = {
  folderId: string
}

export function NewNoteDrawerAction({ folderId }: NewNoteDrawerActionProps) {
  const createNoteMutation = useCreateNoteDrawerMutation()

  return (
    <DrawerAction
      prominent
      disabled={createNoteMutation.isPending}
      icon={<Plus size={18} color="#8b8b97" />}
      label="New note"
      onPress={() => createNoteMutation.mutate(folderId)}
    />
  )
}
