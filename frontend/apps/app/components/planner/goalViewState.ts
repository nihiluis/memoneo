import { atom } from "jotai"

export const showHiddenGoalsAtom = atom(false)
/** Folders are open until they are collapsed. */
export const collapsedGoalFoldersAtom = atom<ReadonlySet<string>>(new Set<string>())
