import { t } from "@/lib/i18n"
import {
  createUnsavedNote,
  markdownFileToNote,
  MarkdownFileInfo,
  parseMarkdownNoteFile,
  serializeMarkdownNote,
  type Note,
  type NoteFileData,
  type NoteSyncDevice,
} from "@memoneo/shared"
import { Directory, File, Paths } from "expo-file-system"

import { DEFAULT_NOTE_FILE_NAME, sanitizeFileSegment } from "./fileSegment"
import { withLocation } from "./location"

const NOTES_DIR_NAME = "notes"

export function getNotesDir() {
  return new Directory(Paths.document, NOTES_DIR_NAME)
}

export function ensureNotesDir() {
  const dir = getNotesDir()
  if (!dir.exists) {
    dir.create({ intermediates: true })
  }
  return dir
}

export async function listLocalMarkdownFiles(): Promise<MarkdownFileInfo[]> {
  const dir = ensureNotesDir()
  return listMarkdownFilesInDirectory(dir, "")
}

export async function listLocalFolderPaths(): Promise<string[]> {
  const dir = ensureNotesDir()
  return listFolderPathsInDirectory(dir, "")
}

export async function listLocalNotes(): Promise<Note[]> {
  const files = await listLocalMarkdownFiles()
  return files.map(markdownFileToNote).sort((a, b) => getNoteTime(b) - getNoteTime(a))
}

export async function writeLocalNote(
  note: Note,
  body: string,
  fileInfo?: NoteFileData
) {
  const notesDir = ensureNotesDir()
  const title = sanitizeFileSegment(fileInfo?.title ?? note.file?.title ?? note.title)
  const relativePath = fileInfo?.path ?? note.file?.path ?? ""
  const targetDir = ensureRelativeDirectory(notesDir, relativePath)
  const file = new File(targetDir, `${title || DEFAULT_NOTE_FILE_NAME}.md`)
  const text = serializeMarkdownNote(
    {
      id: note.id,
      title: note.title || title || DEFAULT_NOTE_FILE_NAME,
      date: note.date,
      version: note.version,
    },
    body
  )

  if (!file.exists) {
    file.create({ intermediates: true, overwrite: true })
  }
  // The asynchronous write() would report a save as done before it is.
  file.writeSync(text)
}

/** Reads and writes synchronously, so the editor cannot save in between. */
export const updateLocalFile: NoteSyncDevice["updateFile"] = async (
  fileInfo,
  update
) => {
  const file = fileInfo.uri
    ? new File(fileInfo.uri)
    : new File(ensureNotesDir(), fileInfo.path, `${fileInfo.fileName}.md`)
  const updated = update(file.exists ? file.textSync() : undefined)
  if (updated && file.exists) {
    file.writeSync(updated.text)
  }
}

export async function createLocalNote(title: string, body: string, path = "") {
  const now = new Date()
  const fileTitle = await uniqueFileTitle(title || DEFAULT_NOTE_FILE_NAME, path)
  const note = {
    ...createUnsavedNote(now),
    id: `local:${[path, fileTitle].filter(Boolean).join("/")}`,
    title: title || fileTitle,
    body,
    decryptedBody: body,
    file: {
      title: fileTitle,
      path,
    },
  } satisfies Note

  await writeLocalNote(note, body, { title: fileTitle, path })
  return note
}

/** Moves the stored file as it is, so text saved elsewhere meanwhile is kept. */
export async function moveLocalNote(note: Note, path: string): Promise<Note> {
  const from = { path: note.file?.path ?? "", title: note.file?.title ?? note.title }
  if (path === from.path) return note
  const title = await uniqueFileTitle(from.title, path)
  const notesDir = ensureNotesDir()
  const file = new File(ensureRelativeDirectory(notesDir, from.path), `${from.title}.md`)
  if (!file.exists) throw new Error(t("editor.noteNotFound"))
  file.moveSync(new File(ensureRelativeDirectory(notesDir, path), `${title}.md`))
  return withLocation(note, { title, path })
}

/** Brings back a deleted note, under another file name if its own was taken. */
export async function restoreLocalNote(note: Note): Promise<Note> {
  const path = note.file?.path ?? ""
  const title = await uniqueFileTitle(note.file?.title ?? note.title, path)
  const restored = withLocation(note, { title, path })
  await writeLocalNote(restored, note.body)
  return restored
}

export async function createLocalFolder(parentPath = "", name = t("drawer.newFolder")) {
  const notesDir = ensureNotesDir()
  const targetParent = ensureRelativeDirectory(notesDir, parentPath)
  const folderName = uniqueDirectoryName(targetParent, name)
  const folder = new Directory(targetParent, folderName)
  folder.create({ intermediates: true })
  return joinRelativePath(parentPath, folderName)
}

export async function deleteLocalMarkdownFile(fileInfo: MarkdownFileInfo) {
  if (!fileInfo.uri) {
    return
  }

  const file = new File(fileInfo.uri)
  if (file.exists) {
    file.delete()
  }
}

export async function deleteLocalNote(note: Note) {
  const fileTitle = note.file?.title
  if (!fileTitle) {
    return
  }

  const notesDir = ensureNotesDir()
  const targetDir = ensureRelativeDirectory(notesDir, note.file?.path ?? "")
  const file = new File(targetDir, `${fileTitle}.md`)
  if (file.exists) {
    file.delete()
  }
}

export async function deleteAllLocalNotes() {
  const notesDir = getNotesDir()
  if (notesDir.exists) {
    notesDir.delete()
  }
  ensureNotesDir()
}

async function listMarkdownFilesInDirectory(
  dir: Directory,
  relativePath: string
): Promise<MarkdownFileInfo[]> {
  const files: MarkdownFileInfo[] = []

  for (const item of dir.list()) {
    if (item instanceof Directory) {
      files.push(
        ...(await listMarkdownFilesInDirectory(
          item,
          joinRelativePath(relativePath, item.name)
        ))
      )
      continue
    }

    if (!item.name.endsWith(".md")) {
      continue
    }

    const text = await item.text()
    const parsed = parseMarkdownNoteFile(text)

    files.push({
      fileName: item.name.slice(0, -".md".length),
      path: relativePath,
      text: parsed.content.trim(),
      modifiedTime: new Date(item.modificationTime ?? Date.now()),
      createdTime: new Date(item.creationTime ?? item.modificationTime ?? Date.now()),
      metadata: parsed.metadata,
      uri: item.uri,
    })
  }

  return files
}

async function listFolderPathsInDirectory(
  dir: Directory,
  relativePath: string
): Promise<string[]> {
  const paths: string[] = []

  for (const item of dir.list()) {
    if (!(item instanceof Directory)) {
      continue
    }

    const path = joinRelativePath(relativePath, item.name)
    paths.push(path, ...(await listFolderPathsInDirectory(item, path)))
  }

  return paths.sort((a, b) => a.localeCompare(b))
}

function ensureRelativeDirectory(root: Directory, relativePath: string) {
  let current = root
  for (const segment of relativePath.split("/").filter(Boolean)) {
    current = new Directory(current, sanitizeFileSegment(segment))
    if (!current.exists) {
      current.create({ intermediates: true })
    }
  }
  return current
}

async function uniqueFileTitle(title: string, path: string) {
  const notes = await listLocalNotes()
  const existing = new Set(
    notes
      .filter(note => (note.file?.path ?? "") === path)
      .map(note => note.file?.title)
      .filter(Boolean)
  )
  const base = sanitizeFileSegment(title) || DEFAULT_NOTE_FILE_NAME
  let next = base
  let index = 2

  while (existing.has(next)) {
    next = `${base} ${index}`
    index += 1
  }

  return next
}

function uniqueDirectoryName(parent: Directory, name: string) {
  const existing = new Set(
    parent
      .list()
      .filter(item => item instanceof Directory)
      .map(item => item.name)
  )
  const base = sanitizeFileSegment(name)
  let next = base
  let index = 2

  while (existing.has(next)) {
    next = `${base} ${index}`
    index += 1
  }

  return next
}

function joinRelativePath(base: string, segment: string) {
  return [base, segment].filter(Boolean).join("/")
}

function getNoteTime(note: Note) {
  return new Date(note.updated_at ?? note.created_at ?? note.date).getTime()
}
