import { describe, expect, it } from "vitest"
import type { MarkdownFileInfo, Note } from "@memoneo/shared"
import { buildPathTree, flattenPathTree } from "./pathTree"
import { syncResult } from "./syncTypes"
import { describeSyncResult, getTransferNotes, transferId } from "./transfer"

const local = (id?: string): MarkdownFileInfo => ({
  fileName: id || "New",
  path: "folder",
  text: "text",
  metadata: { id },
  createdTime: new Date(),
  modifiedTime: new Date(),
})
const remote = (id: string, archived = false) =>
  ({ id, title: id, archived } as Note)

describe("transfer eligibility", () => {
  const files = [local("existing"), local()]
  const notes = [
    remote("existing"),
    remote("missing"),
    remote("archived", true),
  ]
  it("only offers missing non-archived remote notes for download", () => {
    expect(
      getTransferNotes("download", files, notes).map(note => note.id)
    ).toEqual(["missing"])
  })
  it("only offers new local notes for upload", () => {
    expect(
      getTransferNotes("upload", files, notes).map(note => note.id)
    ).toEqual([transferId(files[1])])
  })
  it("offers the union for sync without duplicating linked notes", () => {
    expect(
      new Set(getTransferNotes("sync", files, notes).map(note => note.id))
    ).toEqual(new Set(["existing", "missing", transferId(files[1])]))
  })
  it("handles empty libraries", () => {
    expect(getTransferNotes("sync", [], [])).toEqual([])
  })
})

it("groups transfer notes under shared folders and keeps root notes visible", () => {
  const notes = getTransferNotes(
    "sync",
    [
      { ...local("entry-2025"), path: "Diary/2025" },
      { ...local("entry-2026"), path: "Diary/2026" },
      { ...local("inbox"), path: "" },
    ],
    [
      {
        ...remote("remote-entry"),
        file: { title: "remote-entry", path: "Diary/2026" },
      } as Note,
    ]
  )
  const tree = buildPathTree(notes, note => note.path, note => note.title)

  expect(flattenPathTree(tree, () => false).map(row => row.id)).toEqual([
    "folder:Diary",
    "note:inbox",
  ])
  expect(
    flattenPathTree(tree, id => id === "Diary" || id === "Diary/2026").map(
      row => [row.id, row.depth]
    )
  ).toEqual([
    ["folder:Diary", 0],
    ["folder:Diary/2025", 1],
    ["folder:Diary/2026", 1],
    ["note:entry-2026", 2],
    ["note:remote-entry", 2],
    ["note:inbox", 0],
  ])
})

it("uses the local body for linked notes and keeps remote preview data encrypted", () => {
  const notes = getTransferNotes(
    "sync",
    [{ ...local("linked"), text: "local body" }],
    [
      { ...remote("linked"), body: "old encrypted body", body_iv: "old iv" },
      { ...remote("missing"), body: "encrypted body", body_iv: "iv" },
    ]
  )
  expect(notes).toMatchObject([
    { id: "linked", source: "local", body: "local body" },
    { id: "missing", source: "remote", body: "encrypted body", bodyIv: "iv" },
  ])
})

describe("describeSyncResult", () => {
  it("adds up both directions", () => {
    expect(
      describeSyncResult(
        syncResult({ uploaded: 1, updatedRemote: 2, downloaded: 3, updatedLocal: 4 })
      )
    ).toBe("Completed: 3 uploaded, 7 downloaded.")
  })
  it("mentions skipped notes", () => {
    expect(describeSyncResult(syncResult({ skipped: 1 }))).toContain(
      "1 note was changed while it was syncing."
    )
  })
  it("mentions conflicts", () => {
    expect(describeSyncResult(syncResult({ conflicts: 1 }))).toContain(
      "1 note was edited on two devices."
    )
    expect(describeSyncResult(syncResult({ conflicts: 2 }))).toContain(
      "2 notes were edited on two devices."
    )
  })
})
