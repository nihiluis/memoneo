import {
  ApiError,
  serializeMarkdownNote,
  type MemoneoApiClient,
  type Note,
} from "@memoneo/shared"
import * as fs from "fs"
import * as os from "os"
import * as path from "path"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { getAllMarkdownFiles } from "../lib/files.js"
import { generateProtectedKey } from "../lib/key.js"
import { MemoneoFileCache } from "../shared/fileCache.js"
import { syncNotes } from "../shared/note/sync.js"
import { createSyncDevice } from "../shared/note/syncDevice.js"

const ID = "note-1"
let directory: string
let cache: MemoneoFileCache
let device: ReturnType<typeof createSyncDevice>
let remote: Note
let beforeUpdate: (() => Promise<void>) | undefined

const client = {
  getNotes: async () => ({ data: [{ ...remote }] }),
  updateNote: async (_id: string, update: Partial<Note> & { expected_version: number }) => {
    const hook = beforeUpdate
    beforeUpdate = undefined
    await hook?.()
    if (remote.version !== update.expected_version) {
      return { error: new ApiError("conflict", 409) }
    }
    const { title, body, body_iv } = update
    remote = { ...remote, title: title!, body: body!, body_iv: body_iv!, version: remote.version + 1 }
    return { data: { ...remote } }
  },
  upsertNoteFiles: vi.fn(async () => ({ data: [] })),
} as unknown as MemoneoApiClient

const command = { log: vi.fn(), warn: vi.fn() }
const filePath = (name = "Note") => path.join(directory, `${name}.md`)
const readFile = (name?: string) => fs.readFileSync(filePath(name), "utf-8")
const conflictCopies = () =>
  fs.readdirSync(directory).filter(name => name.includes("(conflict "))

function saveLocal(text: string, version = 1) {
  fs.writeFileSync(
    filePath(),
    serializeMarkdownNote({ id: ID, title: "Note", date: remote.date, version }, text)
  )
}
async function editRemote(text: string) {
  remote = { ...remote, ...(await device.encrypt(text)), version: remote.version + 1 }
}
const sync = async (confirm = async (_question: string) => true) =>
  syncNotes({
    notes: [{ ...remote }],
    mdFiles: await getAllMarkdownFiles(directory, directory),
    cache,
    command,
    apiClient: client,
    device,
    confirm,
  })

beforeEach(async () => {
  vi.clearAllMocks()
  beforeUpdate = undefined
  directory = fs.mkdtempSync(path.join(os.tmpdir(), "memoneo-sync-"))
  cache = {
    trackedNoteIds: [],
    notes: {},
    getOrCreateNoteCacheData: id => cache.notes[id],
    updateNoteCacheData: (id, data) => {
      cache.notes[id] = { ...cache.notes[id], ...data }
    },
  }
  device = createSyncDevice({
    key: await generateProtectedKey(),
    config: { baseDirectory: directory, defaultDirectory: "" },
    cache,
    saveCache: async () => {},
  })
  const date = "2026-01-01T00:00:00.000Z"
  remote = {
    id: ID, user_id: "user-1", title: "Note", date, archived: false, version: 1,
    created_at: date, updated_at: date,
    file: { note_id: ID, title: "Note", path: "" },
    ...(await device.encrypt("original")),
  }
  saveLocal("original")
  await device.rememberSynced(remote, "original")
})

afterEach(() => fs.rmSync(directory, { recursive: true, force: true }))

describe("syncNotes", () => {
  it("asks nothing when nothing changed", async () => {
    const confirm = vi.fn()
    await sync(confirm)
    expect(confirm).not.toHaveBeenCalled()
  })

  it("uploads a local edit", async () => {
    saveLocal("local")
    await sync()
    expect(await device.decrypt(remote)).toBe("local")
    expect(readFile()).toContain("version: 2")
  })

  it("downloads a remote edit when nothing changed locally", async () => {
    await editRemote("remote")
    await sync()
    expect(readFile()).toMatch(/version: 2\n---\nremote$/)
  })

  it("changes nothing when the user declines", async () => {
    await editRemote("remote")
    await sync(async () => false)
    expect(readFile()).toMatch(/version: 1\n---\noriginal$/)
  })

  it("keeps both versions when both sides changed", async () => {
    saveLocal("local")
    await editRemote("remote")
    await sync()
    expect(await device.decrypt(remote)).toBe("remote")
    expect(readFile()).toContain("remote")
    const [copy] = conflictCopies()
    expect(readFile(copy.slice(0, -".md".length))).toMatch(/\nlocal$/)
    expect(readFile(copy.slice(0, -".md".length))).not.toContain("id:")
  })

  it("keeps both versions when another device uploads first", async () => {
    saveLocal("local")
    beforeUpdate = () => editRemote("faster")
    await sync()
    expect(await device.decrypt(remote)).toBe("faster")
    expect(readFile()).toContain("faster")
    expect(conflictCopies()).toHaveLength(1)
  })

  it("leaves the file at its version when the upload fails", async () => {
    saveLocal("local")
    beforeUpdate = async () => {
      throw new Error("offline")
    }
    await expect(sync()).rejects.toThrow("offline")
    expect(readFile()).toMatch(/version: 1\n---\nlocal$/)
  })

  it("does not replace a file edited while the prompt is open", async () => {
    await editRemote("remote")
    await sync(async () => {
      saveLocal("typed during prompt")
      return true
    })
    expect(readFile()).toMatch(/version: 1\n---\ntyped during prompt$/)
    expect(command.warn).toHaveBeenCalledWith(
      expect.stringContaining("was changed while it was syncing")
    )
  })

  it("keeps text saved while an older edit uploads", async () => {
    saveLocal("first")
    await sync(async () => {
      saveLocal("first and second")
      return true
    })
    expect(await device.decrypt(remote)).toBe("first")
    expect(readFile()).toMatch(/version: 2\n---\nfirst and second$/)

    await sync()
    expect(await device.decrypt(remote)).toBe("first and second")
    expect(conflictCopies()).toEqual([])
  })
})
