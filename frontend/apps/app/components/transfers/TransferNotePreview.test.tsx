import { describe, expect, it, vi } from "vitest"
import { testingLibrary } from "../../test/react-native-testing"
import type { TransferNote } from "@/lib/notes/transfer"

const readTransferNote = vi.fn<(note: TransferNote) => Promise<string>>()
vi.doMock("@/lib/notes/sync", () => ({ readTransferNote }))
vi.doMock("lucide-react-native", () => ({ X: () => null }))

const { TransferNotePreview } = await import("./TransferNotePreview")
const { act, fireEvent, render } = testingLibrary

const local: TransferNote = {
  id: "local-note",
  title: "Local note",
  path: "",
  body: "Local note text",
  source: "local",
}
const remote: TransferNote = {
  id: "remote-note",
  title: "Remote note",
  path: "Diary",
  body: "Ciphertext",
  bodyIv: "IV",
  source: "remote",
}

describe("transfer note preview", () => {
  it("shows a remote note's decoded text and closes from its close button", async () => {
    readTransferNote.mockResolvedValueOnce("Remote note text")
    const close = vi.fn()
    const preview = await render(<TransferNotePreview note={remote} onClose={close} />)

    expect(readTransferNote).toHaveBeenLastCalledWith(remote)
    expect(await preview.findByText("Remote note text")).toBeTruthy()
    expect(preview.queryByText("Ciphertext")).toBeNull()

    await fireEvent.press(preview.getByLabelText("Close preview"))
    expect(close).toHaveBeenCalledOnce()
  })

  it("ignores a remote response after switching to a local note", async () => {
    const { promise, resolve } = Promise.withResolvers<string>()
    readTransferNote.mockReturnValueOnce(promise)
    const close = vi.fn()
    const preview = await render(<TransferNotePreview note={remote} onClose={close} />)

    expect(preview.getByLabelText("Loading note preview")).toBeTruthy()
    await preview.rerender(<TransferNotePreview note={local} onClose={close} />)
    await act(async () => resolve("Previous remote note text"))

    expect(preview.getByText("Local note text")).toBeTruthy()
    expect(preview.queryByText("Previous remote note text")).toBeNull()
  })
})
