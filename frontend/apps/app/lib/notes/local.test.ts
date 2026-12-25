import type { MarkdownFileInfo } from "@memoneo/shared"
import { beforeEach, describe, expect, it, vi } from "vitest"

const files = new Map<string, string>()

vi.mock("expo-file-system", () => ({
  Paths: { document: "" },
  Directory: class {},
  File: class {
    constructor(readonly uri: string) {}
    get exists() {
      return files.has(this.uri)
    }
    textSync() {
      return files.get(this.uri)
    }
    writeSync(text: string) {
      files.set(this.uri, text)
    }
  },
}))

const { updateLocalFile } = await import("./local")
const file = { uri: "note.md" } as MarkdownFileInfo

describe("updateLocalFile", () => {
  beforeEach(() => {
    files.clear()
    files.set("note.md", "stored")
  })

  it("finishes the update before other code can save", () => {
    void updateLocalFile(file, text => ({ text: `${text} updated` }))
    expect(files.get("note.md")).toBe("stored updated")
  })

  it("leaves the file alone when the update throws or returns nothing", async () => {
    await updateLocalFile(file, () => undefined)
    await expect(
      updateLocalFile(file, () => {
        throw new Error("changed")
      })
    ).rejects.toThrow("changed")
    expect(files.get("note.md")).toBe("stored")
  })

  it("does not recreate a removed file", async () => {
    files.clear()
    await updateLocalFile(file, () => ({ text: "new" }))
    expect(files.size).toBe(0)
  })
})
