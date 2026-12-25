import type { Note } from "@memoneo/shared"
import { afterEach, describe, expect, it, vi } from "vitest"

import { Platform } from "../../test/mocks/react-native"
import { getAllByType, testingLibrary } from "../../test/react-native-testing"

vi.doMock("lucide-react-native", () => ({
  ChevronDown: () => null,
  ChevronRight: () => null,
  Folder: () => null,
  Ellipsis: () => null,
}))

vi.doMock("@/hooks/useColorScheme", () => ({ useColorScheme: () => ({ isDarkColorScheme: false }) }))
vi.stubGlobal("window", { matchMedia: () => ({ matches: false }) })
const dropNote = vi.fn()
vi.doMock("./useNoteDrop", () => ({ useNoteDrop: () => dropNote }))

const { NoteTreeRow } = await import("./NoteTreeRow")
const { fireEvent, render } = testingLibrary

const note = { id: "note-1", title: "My note" } as Note

async function renderRow() {
  const onSelectNote = vi.fn()
  const onOpenNoteOptions = vi.fn()
  const result = await render(
    <NoteTreeRow
      expanded={false}
      firstInCard
      lastInCard
      item={{ kind: "note", id: note.id, depth: 0, note }}
      onOpenNoteOptions={onOpenNoteOptions}
      onSelectFolder={vi.fn()}
      onSelectNote={onSelectNote}
      onToggleFolder={vi.fn()}
      selectedFolderId=""
      selectedNoteId={note.id}
    />
  )
  return { result, onSelectNote, onOpenNoteOptions }
}

afterEach(() => {
  Platform.OS = "ios"
})

describe("NoteTreeRow", () => {
  it("keeps web selection and options as independent sibling buttons", async () => {
    Platform.OS = "web"
    const { result, onSelectNote, onOpenNoteOptions } = await renderRow()
    const buttons = getAllByType(result, "Pressable")

    expect(buttons).toHaveLength(2)
    for (const button of buttons) {
      let ancestor = button.parent
      while (ancestor) {
        expect(ancestor.type).not.toBe("Pressable")
        ancestor = ancestor.parent
      }
    }
    await fireEvent.press(result.getByLabelText("Options for My note"))
    expect(onOpenNoteOptions).toHaveBeenCalledWith(note)
    expect(onSelectNote).not.toHaveBeenCalled()

    await fireEvent.press(result.getByLabelText("My note"))
    expect(onSelectNote).toHaveBeenCalledWith(note.id)
    expect(onOpenNoteOptions).toHaveBeenCalledOnce()
  })

  it("has no options button with a finger, where holding opens them", async () => {
    const { result } = await renderRow()
    expect(getAllByType(result, "Pressable")).toHaveLength(1)
  })
})
