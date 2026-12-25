import { describe, expect, it } from "vitest"

import { classifyIncomingNote } from "./incomingNote"

const base = { title: "Note", body: "text" }

describe("classifyIncomingNote", () => {
  it("adopts new metadata when only whitespace differs", () => {
    const incoming = { title: "Note", body: "text\n" }
    expect(classifyIncomingNote(base, incoming, false)).toBe("adopt")
    expect(classifyIncomingNote(base, incoming, true)).toBe("adopt")
  })

  it("reloads changed content only without unsaved changes", () => {
    const incoming = { title: "Note", body: "remote" }
    expect(classifyIncomingNote(base, incoming, false)).toBe("reload")
    expect(classifyIncomingNote(base, incoming, true)).toBe("keepDraft")
  })

  it("treats a changed title as changed content", () => {
    expect(classifyIncomingNote(base, { ...base, title: "New" }, false)).toBe("reload")
  })
})
