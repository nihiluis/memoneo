import { atom } from "jotai"

/** Goals achieved today are shown either way. */
export const showCompletedGoalsAtom = atom(false)
/** Folders are open until they are collapsed. */
export const collapsedGoalFoldersAtom = atom<ReadonlySet<string>>(new Set<string>())
