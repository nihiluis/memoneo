import { atom, useAtomValue } from "jotai"

import { dragItemAtom } from "@/components/drag/dragState"

const heldNoteIdAtom = atom(get => {
  const item = get(dragItemAtom)
  return item?.kind === "note" ? item.note.id : null
})

export function useHeldNoteId() {
  return useAtomValue(heldNoteIdAtom)
}
