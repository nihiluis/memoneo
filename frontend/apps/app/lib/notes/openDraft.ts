import { atom } from "jotai"

/**
 * Saves the text typed in the open note, if there is any. Moving or deleting a
 * note has to run this first: a note that was never synced gets a new id when
 * it moves, and the editor drops unsaved text when the id changes.
 */
export const openDraftAtom = atom<{ save: () => Promise<void> } | null>(null)
