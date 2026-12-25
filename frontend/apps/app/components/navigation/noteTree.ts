import type { Note } from "@memoneo/shared"
import {
  buildPathTree,
  flattenPathTree,
  getDirectorySegments,
  getFolderId,
  type PathTreeNode,
  type PathTreeRow,
} from "@/lib/notes/pathTree"

export type NoteTreeNode = PathTreeNode<Note>
export type TreeRow = PathTreeRow<Note>

export function buildNoteTree(
  notes: Note[],
  folderPaths: readonly string[] = []
) {
  return buildPathTree(
    notes,
    note => note.file?.path ?? "",
    getNoteTitle,
    folderPaths
  )
}

export function flattenVisibleTree(
  root: NoteTreeNode,
  expandedFolderIds: Set<string>
) {
  return flattenPathTree(root, folderId => expandedFolderIds.has(folderId))
}

export function getSelectedFolderIds(notes: Note[], selectedNoteId: string) {
  const selectedNote = notes.find(note => note.id === selectedNoteId)
  if (!selectedNote) {
    return []
  }

  const folderIds: string[] = []
  let currentFolderId = ""
  getDirectorySegments(selectedNote.file?.path?.trim() ?? "").forEach(segment => {
    currentFolderId = getFolderId(currentFolderId, segment)
    folderIds.push(currentFolderId)
  })
  return folderIds
}

export function getNoteFolderId(note: Note) {
  return getDirectorySegments(note.file?.path?.trim() ?? "").join("/")
}

export function getFolderPathFromId(folderId: string) {
  return folderId
}

export function getNoteTitle(note: Note) {
  const logical = note.title?.trim()
  if (logical) {
    return logical
  }
  return note.file?.title ?? note.title ?? ""
}

export function setsAreEqual<T>(left: Set<T>, right: Set<T>) {
  if (left.size !== right.size) {
    return false
  }
  for (const value of left) {
    if (!right.has(value)) {
      return false
    }
  }
  return true
}

export type CardPosition = { first: boolean; last: boolean }

/** Every top folder with its open content is a card, and notes outside folders share one. */
export function getCardPositions(rows: TreeRow[]): CardPosition[] {
  const cards = rows.map(row => getDirectorySegments(getRowFolderId(row))[0] ?? "")
  return cards.map((card, index) => ({
    first: card !== cards[index - 1],
    last: card !== cards[index + 1],
  }))
}

/** The folder a note lands in when it is dropped on this row. */
export function getRowFolderId(row: TreeRow) {
  return row.kind === "folder" ? row.folder.id : getNoteFolderId(row.note)
}
