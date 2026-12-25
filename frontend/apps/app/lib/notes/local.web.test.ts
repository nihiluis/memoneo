import "fake-indexeddb/auto"
import { beforeEach, describe, expect, it } from "vitest"
import {
  createLocalFolder,
  createLocalNote,
  deleteAllLocalNotes,
  deleteLocalMarkdownFile,
  deleteLocalNote,
  listLocalFolderPaths,
  listLocalMarkdownFiles,
  listLocalNotes,
  moveLocalNote,
  restoreLocalNote,
  writeLocalNote,
} from "./local.web"

describe("browser note persistence", () => {
  beforeEach(deleteAllLocalNotes)
  it("persists edits across storage connections while preserving note identity", async () => {
    const note = await createLocalNote("A note", "First body", "work/project")
    await writeLocalNote({ ...note, title: "Edited title" }, "Updated **body**")
    const [loaded] = await listLocalNotes()
    expect(loaded).toMatchObject({
      id: note.id,
      title: "Edited title",
      body: "Updated **body**",
      file: { path: "work/project", title: "A note" },
    })
    expect(await listLocalFolderPaths()).toEqual(["work", "work/project"])
  })
  it("preserves remote IDs and versions for subsequent sync", async () => {
    const note = await createLocalNote("Synced", "body")
    await writeLocalNote(
      { ...note, id: "remote-id", version: 7 },
      "remote body"
    )
    const [file] = await listLocalMarkdownFiles()
    expect(file.metadata).toMatchObject({ id: "remote-id", version: 7 })
    expect((await listLocalNotes())[0].id).toBe("remote-id")
  })
  it("preserves downloaded creation and modification timestamps", async () => {
    const note = await createLocalNote("Remote", "body")
    await writeLocalNote({
      ...note, id: "remote-id",
      created_at: "2021-01-02T03:04:05.000Z",
      updated_at: "2024-05-06T07:08:09.000Z",
    }, "downloaded body")
    expect((await listLocalNotes())[0]).toMatchObject({
      created_at: "2021-01-02T03:04:05.000Z",
      updated_at: "2024-05-06T07:08:09.000Z",
    })
  })
  it("creates unique files and empty folders without overwriting existing content", async () => {
    await createLocalNote("Same", "one")
    await createLocalNote("Same", "two")
    expect(
      (await listLocalMarkdownFiles()).map(file => file.fileName).sort()
    ).toEqual(["Same", "Same 2"])
    expect(await createLocalFolder("", "Empty")).toBe("Empty")
    expect(await createLocalFolder("", "Empty")).toBe("Empty 2")
    expect(await listLocalFolderPaths()).toEqual(["Empty", "Empty 2"])
  })
  it("deletes individual notes and resets all notes and folders", async () => {
    const note = await createLocalNote("Delete me", "body", "folder")
    await deleteLocalNote(note)
    expect(await listLocalNotes()).toEqual([])
    await createLocalNote("Other", "body")
    await deleteLocalMarkdownFile((await listLocalMarkdownFiles())[0])
    expect(await listLocalNotes()).toEqual([])
    await createLocalNote("Reset me", "body", "another")
    await deleteAllLocalNotes()
    expect(await listLocalNotes()).toEqual([])
    expect(await listLocalFolderPaths()).toEqual([])
  })
  it("moves a note with its stored text and never replaces another note", async () => {
    const note = await createLocalNote("Soup", "first", "Ideas")
    await createLocalNote("Soup", "other", "Recipes")
    await writeLocalNote(note, "saved later")
    const moved = await moveLocalNote(note, "Recipes")
    expect(moved).toMatchObject({ id: "local:Recipes/Soup 2", file: { title: "Soup 2", path: "Recipes" } })
    const notes = await listLocalNotes()
    expect(notes.map(({ id, body }) => `${id}: ${body}`).sort()).toEqual([
      "local:Recipes/Soup 2: saved later",
      "local:Recipes/Soup: other",
    ])
    expect(await listLocalFolderPaths()).toEqual(["Ideas", "Recipes"])
  })
  it("keeps the identity of a synced note when moving it out of its folder", async () => {
    const note = await createLocalNote("Synced", "body", "Work")
    const synced = { ...note, id: "remote-id", version: 7 }
    await writeLocalNote(synced, "body")
    expect((await moveLocalNote(synced, "")).id).toBe("remote-id")
    const [file] = await listLocalMarkdownFiles()
    expect(file).toMatchObject({ path: "", fileName: "Synced", metadata: { id: "remote-id", version: 7 } })
    await expect(moveLocalNote(synced, "Elsewhere")).rejects.toThrow("could not be found")
  })
  it("restores a deleted note beside one that took its name", async () => {
    const note = await createLocalNote("Untitled", "old")
    await deleteLocalNote(note)
    await createLocalNote("Untitled", "new")
    expect((await restoreLocalNote(note)).id).toBe("local:Untitled 2")
    expect((await listLocalNotes()).map(({ body }) => body).sort()).toEqual(["new", "old"])
  })
})
