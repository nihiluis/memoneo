export const DEFAULT_NOTE_FILE_NAME = "Untitled"

/** Makes a note title or folder name usable as one part of a file path. */
export function sanitizeFileSegment(value: string | null | undefined) {
  return (
    (value || DEFAULT_NOTE_FILE_NAME)
      .replace(/[\\/:*?"<>|]/g, " ")
      .replace(/\s+/g, " ")
      .trim() || DEFAULT_NOTE_FILE_NAME
  )
}
