import "fake-indexeddb/auto"
import { ApiError, type Note, type NoteFileData } from "@memoneo/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

import * as local from "./local.web"

const IV = "0123456789abcdef"
const auth = { token: "token", userId: "user-1" }
const ID = "note-1"

const storage = new Map<string, string>()
const server = {
  notes: new Map<string, Note>(),
  beforeUpdate: undefined as (() => void | Promise<void>) | undefined,
}

/** Changes a note like another device would. */
function editRemote(text: string, changes: Partial<Note> = {}, id = ID) {
  const note = server.notes.get(id)!
  server.notes.set(id, {
    ...note,
    body: text,
    version: note.version + 1,
    updated_at: new Date().toISOString(),
    ...changes,
  })
}

function addRemote(id: string, title: string, text: string) {
  const now = new Date().toISOString()
  server.notes.set(id, {
    id,
    user_id: auth.userId,
    title,
    body: text,
    body_iv: IV,
    date: now,
    archived: false,
    version: 1,
    created_at: now,
    updated_at: now,
    file: { note_id: id, title, path: "" },
  })
}

const client = {
  getNotes: async () => ({ data: structuredClone([...server.notes.values()]) }),
  upsertNotes: async (inputs: Note[]) => {
    for (const input of inputs) {
      addRemote(input.id, input.title, input.body)
    }
    return { data: inputs.map(input => server.notes.get(input.id)!) }
  },
  updateNote: async (id: string, update: Partial<Note> & { expected_version: number }) => {
    const beforeUpdate = server.beforeUpdate
    server.beforeUpdate = undefined
    await beforeUpdate?.()
    if (server.notes.get(id)!.version !== update.expected_version) {
      return { error: new ApiError("conflict", 409) }
    }
    editRemote(update.body!, { title: update.title })
    return { data: server.notes.get(id)! }
  },
  upsertNoteFiles: async (files: NoteFileData[]) => {
    for (const file of files) server.notes.get(file.note_id!)!.file = file
    return { data: files }
  },
}

vi.doMock("@memoneo/shared", async importOriginal => ({
  ...(await importOriginal<object>()),
  createApiClient: () => client,
}))
vi.doMock("@/modules/enckey", () => ({
  default: {
    encryptText: async (text: string) => IV + text,
    decryptText: async (text: string) => text,
  },
}))
vi.doMock("@/lib/settings/urls", () => ({ getApiUrl: () => "" }))
vi.doMock("expo-crypto", () => ({ randomUUID: () => crypto.randomUUID() }))
vi.doMock("./hash", () => ({ md5HashText: async (text: string) => `hash:${text}` }))
vi.doMock("./local", () => local)
vi.doMock("@react-native-async-storage/async-storage", () => ({
  default: {
    getItem: async (key: string) => storage.get(key) ?? null,
    setItem: async (key: string, value: string) => void storage.set(key, value),
  },
}))

const { syncLocalNote, syncNotes, uploadLocalNote } = await import("./sync")

const localNote = async (id = ID) =>
  (await local.listLocalNotes()).find(note => note.id === id)!
async function editLocal(text: string, changes: Partial<Note> = {}) {
  await local.writeLocalNote({ ...(await localNote()), ...changes }, text)
}
const conflictCopies = async () =>
  (await local.listLocalNotes()).filter(note => note.title.includes("(conflict "))

beforeEach(async () => {
  vi.restoreAllMocks()
  storage.clear()
  server.notes.clear()
  server.beforeUpdate = undefined
  await local.deleteAllLocalNotes()
  addRemote(ID, "Note", "original")
  await syncNotes(auth)
})

describe("syncNotes", () => {
  it("changes nothing when both sides are unchanged", async () => {
    expect(await syncNotes(auth)).toEqual({
      downloaded: 0, uploaded: 0, updatedLocal: 0, updatedRemote: 0, conflicts: 0, skipped: 0,
    })
    expect(server.notes.get(ID)!.version).toBe(1)
  })

  it("uploads a local edit", async () => {
    await editLocal("local")
    expect(await syncNotes(auth)).toMatchObject({ updatedRemote: 1, conflicts: 0 })
    expect(server.notes.get(ID)).toMatchObject({ body: "local", version: 2 })
    expect(await localNote()).toMatchObject({ body: "local", version: 2 })
  })

  it("uploads an edited title", async () => {
    await editLocal("original", { title: "Renamed" })
    expect(await syncNotes(auth)).toMatchObject({ updatedRemote: 1 })
    expect(server.notes.get(ID)).toMatchObject({ title: "Renamed", version: 2 })
  })

  it("downloads a remote edit", async () => {
    editRemote("remote")
    expect(await syncNotes(auth)).toMatchObject({ updatedLocal: 1, conflicts: 0 })
    expect(await localNote()).toMatchObject({ body: "remote", version: 2 })
  })

  it("downloads remote text even when the file location differs", async () => {
    editRemote("remote", { file: { note_id: ID, title: "Note", path: "Elsewhere" } })
    await syncNotes(auth)
    expect(await localNote()).toMatchObject({ body: "remote", version: 2 })
    expect(server.notes.get(ID)!.body).toBe("remote")
  })

  it("keeps both versions when both sides changed", async () => {
    await editLocal("local")
    editRemote("remote")

    expect(await syncNotes(auth)).toMatchObject({ conflicts: 1, updatedRemote: 0 })
    expect(server.notes.get(ID)).toMatchObject({ body: "remote", version: 2 })
    expect(await localNote()).toMatchObject({ body: "remote", version: 2 })
    expect(await conflictCopies()).toMatchObject([{ body: "local" }])

    expect(await syncNotes(auth)).toMatchObject({ uploaded: 1, conflicts: 0 })
    expect([...server.notes.values()].map(note => note.body).sort()).toEqual([
      "local",
      "remote",
    ])
  })

  it("only updates the version when both sides made the same edit", async () => {
    await editLocal("same")
    editRemote("same")
    expect(await syncNotes(auth)).toMatchObject({ conflicts: 0, updatedRemote: 0 })
    expect(await localNote()).toMatchObject({ body: "same", version: 2 })
    expect(await conflictCopies()).toEqual([])
  })

  it("detects a conflict without a cached hash", async () => {
    await editLocal("local")
    editRemote("remote")
    storage.clear()
    expect(await syncNotes(auth)).toMatchObject({ conflicts: 1 })
    expect(await conflictCopies()).toMatchObject([{ body: "local" }])
  })

  it("keeps both versions when another device uploads during the sync", async () => {
    await editLocal("local")
    server.beforeUpdate = () => editRemote("faster")

    expect(await syncNotes(auth)).toMatchObject({ conflicts: 1, updatedRemote: 0 })
    expect(server.notes.get(ID)!.body).toBe("faster")
    expect(await localNote()).toMatchObject({ body: "faster" })
    expect(await conflictCopies()).toMatchObject([{ body: "local" }])
  })

  it("keeps text saved while the note uploads and uploads it next", async () => {
    await editLocal("first")
    server.beforeUpdate = () => editLocal("first and second")

    expect(await syncNotes(auth)).toMatchObject({ updatedRemote: 1, skipped: 0 })
    expect(server.notes.get(ID)).toMatchObject({ body: "first", version: 2 })
    expect(await localNote()).toMatchObject({ body: "first and second", version: 2 })

    expect(await syncNotes(auth)).toMatchObject({ updatedRemote: 1, conflicts: 0 })
    expect(server.notes.get(ID)).toMatchObject({ body: "first and second", version: 3 })
  })

  it("skips a note saved while its remote version downloads", async () => {
    editRemote("remote")
    const { default: enckey } = await import("@/modules/enckey")
    vi.spyOn(enckey, "decryptText").mockImplementationOnce(async text => {
      await editLocal("just saved")
      return text
    })

    expect(await syncNotes(auth)).toMatchObject({ updatedLocal: 0, skipped: 1 })
    expect(await localNote()).toMatchObject({ body: "just saved", version: 1 })

    expect(await syncNotes(auth)).toMatchObject({ conflicts: 1, skipped: 0 })
    expect(await conflictCopies()).toMatchObject([{ body: "just saved" }])
    expect(server.notes.get(ID)!.body).toBe("remote")
  })

  it("still has the local text if it stops before replacing the original", async () => {
    await editLocal("local")
    editRemote("remote")
    const { default: enckey } = await import("@/modules/enckey")
    // Reads: compare with the remote text, then replace the local text.
    vi.spyOn(enckey, "decryptText")
      .mockResolvedValueOnce("remote")
      .mockRejectedValueOnce(new Error("interrupted"))

    await expect(syncNotes(auth)).rejects.toThrow("interrupted")
    expect(await localNote()).toMatchObject({ body: "local", version: 1 })
    expect(await conflictCopies()).toMatchObject([{ body: "local" }])

    await syncNotes(auth)
    expect(server.notes.get(ID)!.body).toBe("remote")
    expect((await conflictCopies()).every(note => note.body === "local")).toBe(true)
  })

  it("does not replace a local note that has the name of a downloaded one", async () => {
    await local.createLocalNote("Twin", "mine")
    addRemote("note-2", "Twin", "theirs")
    await syncNotes(auth)
    expect((await local.listLocalNotes()).map(note => note.body).sort()).toEqual([
      "mine",
      "original",
      "theirs",
    ])
  })
})

describe("single note sync", () => {
  it("overwrites the remote version the user confirmed", async () => {
    await editLocal("local")
    editRemote("remote")
    const confirmOverwrite = vi.fn().mockResolvedValue(true)
    await uploadLocalNote(auth, await localNote(), { confirmOverwrite })
    expect(confirmOverwrite).toHaveBeenCalledOnce()
    expect(server.notes.get(ID)).toMatchObject({ body: "local", version: 3 })
  })

  it("does not overwrite an edit made after the user confirmed", async () => {
    await editLocal("local")
    editRemote("remote")
    const confirmOverwrite = async () => {
      editRemote("even newer")
      return true
    }
    await expect(
      uploadLocalNote(auth, await localNote(), { confirmOverwrite })
    ).rejects.toThrow("Nothing was overwritten")
    expect(server.notes.get(ID)!.body).toBe("even newer")
    expect((await localNote()).body).toBe("local")
  })

  it("fails without overwriting a note saved during the download", async () => {
    editRemote("remote")
    const { default: enckey } = await import("@/modules/enckey")
    vi.spyOn(enckey, "decryptText").mockImplementationOnce(async text => {
      await editLocal("just saved")
      return text
    })
    await expect(
      syncLocalNote(auth, await localNote(), "sync")
    ).rejects.toThrow("was changed while it was syncing")
    expect((await localNote()).body).toBe("just saved")
  })

  it("downloads a remote edit", async () => {
    editRemote("remote")
    await syncLocalNote(auth, await localNote(), "sync")
    expect(await localNote()).toMatchObject({ body: "remote", version: 2 })
  })
})
