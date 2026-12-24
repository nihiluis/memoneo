import { describe, expect, it } from "vitest"
import { buildPathTree } from "./pathTree"
import {
  getFolderNoteIds,
  getTransferSelectionState,
  toggleTransferSelection,
} from "./transferSelection"

describe("transfer folder selection", () => {
  const notes = [
    { id: "direct", path: "Diary" },
    { id: "nested", path: "Diary/2026" },
    { id: "unrelated", path: "Diary backups" },
  ]
  const buildTree = (matchingNotes: typeof notes) =>
    buildPathTree(matchingNotes, note => note.path, note => note.id)

  it("selects mixed folders recursively and clears fully selected folders", () => {
    const ids = getFolderNoteIds(buildTree(notes).folders[0])
    const selected = new Set(["direct", "unrelated"])
    expect(ids).toEqual(["direct", "nested"])
    expect(getTransferSelectionState(selected, ids)).toBe("mixed")

    const filled = toggleTransferSelection(selected, ids)
    expect(getTransferSelectionState(filled, ids)).toBe(true)
    const cleared = toggleTransferSelection(filled, ids)
    expect(getTransferSelectionState(cleared, ids)).toBe(false)
    expect([...cleared]).toEqual(["unrelated"])
  })

  it("selects matching descendants when the folder tree is filtered", () => {
    const ids = getFolderNoteIds(buildTree([notes[1]]).folders[0])
    expect([...toggleTransferSelection(new Set(), ids)]).toEqual(["nested"])
  })
})
