import type { Note } from "@memoneo/shared"

export type NoteContent = Pick<Note, "title" | "body">

// Files are saved with trimmed text, so surrounding whitespace isn't a change.
const sameContent = (a: NoteContent, b: NoteContent) =>
  a.title.trim() === b.title.trim() && a.body.trim() === b.body.trim()

/**
 * What the open editor does when its note was replaced, for example by a sync:
 * - `adopt`: same content the draft started from, so only metadata changed
 * - `reload`: new content and no unsaved changes, so show it
 * - `keepDraft`: new content and unsaved changes. The draft must keep the
 *   version it started from; saving it as the new version would make the next
 *   sync overwrite the other device's edit instead of detecting the conflict.
 */
export function classifyIncomingNote(
  base: NoteContent | null,
  incoming: NoteContent,
  hasUnsavedChanges: boolean
): "adopt" | "reload" | "keepDraft" {
  if (base && sameContent(base, incoming)) return "adopt"
  return hasUnsavedChanges ? "keepDraft" : "reload"
}
