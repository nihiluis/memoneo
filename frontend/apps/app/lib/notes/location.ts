import { localNoteId, type Note } from "@memoneo/shared"

/** The note as it is listed from another file. Notes never synced are identified by their file. */
export function withLocation(note: Note, { title, path }: { title: string; path: string }): Note {
  return {
    ...note,
    id: note.id.startsWith("local:") ? localNoteId({ fileName: title, path }) : note.id,
    file: { ...note.file, title, path },
  }
}
