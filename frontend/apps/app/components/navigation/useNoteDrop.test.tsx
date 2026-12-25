import "fake-indexeddb/auto"
import type { Note } from "@memoneo/shared"
import { QueryClient, QueryClientProvider } from "@tanstack/react-query"
import { createStore, Provider } from "jotai"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { testingLibrary } from "../../test/react-native-testing"

const alert = vi.fn()
vi.doMock("@/lib/alert", () => ({ Alert: { alert } }))
vi.doMock("@/lib/notes/local", () => import("@/lib/notes/local.web"))
const { createLocalNote, deleteAllLocalNotes, listLocalNotes, writeLocalNote } = await import("@/lib/notes/local.web")
const { NOTES_LOCAL_QUERY_KEY } = await import("@/lib/notes/query")
const { openDraftAtom } = await import("@/lib/notes/openDraft")
const { notesAtom, selectedNoteIdAtom, drawerExpandedFolderIdsAtom } = await import("@/lib/notes/state")
const { toastAtom } = await import("@/components/ui/Toast")
const { useNoteDrop } = await import("./useNoteDrop")

async function setup(notes: Note[], selectedId = "") {
  const store = createStore()
  store.set(notesAtom, notes)
  store.set(selectedNoteIdAtom, selectedId)
  const queryClient = new QueryClient()
  queryClient.setQueryData(NOTES_LOCAL_QUERY_KEY, notes)
  let drop!: ReturnType<typeof useNoteDrop>
  function Probe() {
    drop = useNoteDrop()
    return null
  }
  await testingLibrary.render(
    <QueryClientProvider client={queryClient}><Provider store={store}><Probe /></Provider></QueryClientProvider>
  )
  return { store, drop, queryClient }
}
const stored = async () => (await listLocalNotes()).map(note => `${note.id}: ${note.body}`).sort()

describe("useNoteDrop", () => {
  beforeEach(async () => {
    vi.clearAllMocks()
    await deleteAllLocalNotes()
  })

  it("saves unsaved text before moving the open note, and can move it back", async () => {
    const note = await createLocalNote("Soup", "old", "Ideas")
    const { store, drop, queryClient } = await setup([note], note.id)
    store.set(openDraftAtom, {
      save: async () => {
        await writeLocalNote(note, "typed")
        // Like the editor, which leaves the atom to the next render.
        queryClient.setQueryData(NOTES_LOCAL_QUERY_KEY, [{ ...note, body: "typed" }])
      },
    })
    await drop("folder:Recipes", note)
    expect(await stored()).toEqual(["local:Recipes/Soup: typed"])
    expect(store.get(selectedNoteIdAtom)).toBe("local:Recipes/Soup")
    expect(store.get(notesAtom)).toMatchObject([{ id: "local:Recipes/Soup", body: "typed" }])
    expect(store.get(drawerExpandedFolderIdsAtom).has("Recipes")).toBe(true)

    store.set(openDraftAtom, null)
    await store.get(toastAtom)?.undo?.()
    expect(await stored()).toEqual(["local:Ideas/Soup: typed"])
    expect(store.get(selectedNoteIdAtom)).toBe("local:Ideas/Soup")
  })

  it("brings back text that was only typed before deleting", async () => {
    const note = await createLocalNote("Soup", "old")
    const { store, drop, queryClient } = await setup([note], note.id)
    store.set(openDraftAtom, {
      save: async () => {
        await writeLocalNote(note, "typed")
        queryClient.setQueryData(NOTES_LOCAL_QUERY_KEY, [{ ...note, body: "typed" }])
      },
    })
    await drop("bin", note)
    await store.get(toastAtom)?.undo?.()
    expect(await stored()).toEqual(["local:Soup: typed"])
  })

  it("leaves the note alone when its unsaved text cannot be saved", async () => {
    const note = await createLocalNote("Soup", "old", "Ideas")
    const { store, drop } = await setup([note], note.id)
    store.set(openDraftAtom, { save: async () => { throw new Error("full") } })
    await drop("bin", note)
    await drop("folder:Recipes", note)
    expect(await stored()).toEqual(["local:Ideas/Soup: old"])
  })

  it("deletes with undo and selects another note meanwhile", async () => {
    const note = await createLocalNote("Soup", "text")
    const other = await createLocalNote("Other", "")
    const { store, drop } = await setup([note, other], note.id)
    await drop("bin", note)
    expect(await stored()).toEqual(["local:Other: "])
    expect(store.get(selectedNoteIdAtom)).toBe(other.id)
    await store.get(toastAtom)?.undo?.()
    expect(await stored()).toEqual(["local:Other: ", "local:Soup: text"])
    expect(store.get(selectedNoteIdAtom)).toBe(note.id)
  })

  it("does nothing when dropped on its own folder, and reports a failed move", async () => {
    const note = await createLocalNote("Soup", "text", "Ideas")
    const { store, drop } = await setup([note])
    await drop("folder:Ideas", note)
    expect(store.get(toastAtom)).toBeNull()
    await deleteAllLocalNotes()
    await drop("folder:Recipes", note)
    expect(alert).toHaveBeenCalledWith("Move failed", "This note could not be found.")
  })
})
