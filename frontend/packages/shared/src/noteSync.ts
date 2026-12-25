import { isVersionConflict, type MemoneoApiClient, type Note } from "./api.js"
import {
  parseMarkdownNoteFile,
  serializeMarkdownNote,
  type MarkdownFileInfo,
} from "./notes.js"

/**
 * - `none`: both sides are the same version and nothing changed locally
 * - `upload`: only this device changed the note
 * - `download`: only the server has a newer version
 * - `adopt`: both changed to the same content, so only the version is outdated
 * - `conflict`: both changed to different content
 */
export type SyncDecision = "none" | "upload" | "download" | "adopt" | "conflict"

/** What this device knows about the last time it synced a note. */
export type LastSyncedNote = {
  lastMd5Hash?: string
  /** Missing in entries saved before titles were tracked. */
  lastTitle?: string
}

export type FileUpdate = {
  text: string
  /** The time to show as last modified. Unset keeps the current one. */
  modifiedAt?: string
}

/** Storage and encryption of the app or CLI running the sync. */
export interface NoteSyncDevice {
  hashText(text: string): string | Promise<string>
  encrypt(text: string): Promise<Pick<Note, "body" | "body_iv">>
  decrypt(note: Pick<Note, "body" | "body_iv">): Promise<string>
  /** Saves the text as a new note without an ID, next to `file`. */
  createConflictCopy(file: MarkdownFileInfo, title: string): Promise<unknown>
  /**
   * Reads the stored file and writes what `update` returns, without letting
   * another save happen in between. `update` gets undefined if the file is
   * gone, returns undefined to leave it alone, and may throw.
   */
  updateFile(
    file: MarkdownFileInfo,
    update: (storedText: string | undefined) => FileUpdate | undefined
  ): Promise<void>
  /** Stores the synced state for the next sync's `LastSyncedNote`. */
  rememberSynced(note: Note, text: string): Promise<void>
}

/** The file was saved or removed after the sync read it. */
export class LocalNoteChangedError extends Error {
  constructor(title: string) {
    super(
      `"${title}" was changed while it was syncing. Your changes were kept. Sync it again.`
    )
    this.name = "LocalNoteChangedError"
  }
}

export function getLocalTitle(
  file: Pick<MarkdownFileInfo, "fileName" | "metadata">
) {
  return (file.metadata.title ?? file.fileName).trim()
}

export function hasSameLocation(file: MarkdownFileInfo, remote: Note) {
  return file.fileName === remote.file?.title && file.path === remote.file?.path
}

/**
 * Compares both sides with the last synced state: the version saved in the
 * local file, and the text hash and title this device remembers.
 */
export async function decideSync(
  device: Pick<NoteSyncDevice, "hashText" | "decrypt">,
  file: MarkdownFileInfo,
  remote: Note,
  last: LastSyncedNote | undefined
): Promise<SyncDecision> {
  const remoteIsNewer = remote.version > (file.metadata.version ?? 0)
  const title = getLocalTitle(file)
  const sameTitle = title === remote.title.trim()
  const hasSameText = async () =>
    file.text.trim() === (await device.decrypt(remote)).trim()

  // Without a remembered hash, different text counts as a local change: it may
  // be one, and treating it as unchanged could discard it.
  const textChanged = last?.lastMd5Hash
    ? (await device.hashText(file.text.trim())) !== last.lastMd5Hash
    : !(await hasSameText())
  const titleChanged =
    last?.lastTitle !== undefined
      ? title !== last.lastTitle.trim()
      : !remoteIsNewer && !sameTitle

  if (!textChanged && !titleChanged) return remoteIsNewer ? "download" : "none"
  if (!remoteIsNewer) return "upload"
  return sameTitle && (await hasSameText()) ? "adopt" : "conflict"
}

/**
 * Replaces the remote content with the local file's. The server rejects this
 * with a version conflict if the note is no longer the given `remote` version.
 */
export async function uploadNoteContent(
  client: MemoneoApiClient,
  device: NoteSyncDevice,
  file: MarkdownFileInfo,
  remote: Note
): Promise<Note> {
  const { data, error } = await client.updateNote(remote.id, {
    title: getLocalTitle(file),
    ...(await device.encrypt(file.text)),
    date: file.metadata.date ?? remote.date,
    expected_version: remote.version,
    // Servers without expected_version support still need the new version.
    version: remote.version + 1,
  })
  if (error) throw error
  if (!data) throw new Error("Unable to update remote note")

  await markFileUploaded(device, file, data)
  await device.rememberSynced(data, file.text)
  return data
}

/**
 * Writes the uploaded note's ID and version into its file. Text or a title
 * saved during the upload stays: it is based on the uploaded version, so the
 * next sync uploads it as a normal edit.
 */
export async function markFileUploaded(
  device: Pick<NoteSyncDevice, "updateFile">,
  file: MarkdownFileInfo,
  uploaded: Note
) {
  await device.updateFile(file, storedText => {
    if (storedText === undefined) return undefined
    const { content, metadata } = parseMarkdownNoteFile(storedText)
    if (metadata.id !== file.metadata.id) return undefined

    const sameTitle = metadata.title === file.metadata.title
    const unchanged = sameTitle && content.trim() === file.text.trim()
    return {
      text: serializeMarkdownNote(
        { ...uploaded, title: sameTitle ? uploaded.title : metadata.title! },
        content
      ),
      modifiedAt: unchanged ? uploaded.updated_at : undefined,
    }
  })
}

/**
 * Writes the remote content into the local file, keeping the file's location.
 * Discards the edits in `file`, so they must be saved elsewhere or confirmed
 * first, but throws LocalNoteChangedError if the file has any newer ones.
 */
export async function replaceFileContent(
  device: NoteSyncDevice,
  file: MarkdownFileInfo,
  remote: Note
) {
  const text = await device.decrypt(remote)
  await device.updateFile(file, storedText => {
    assertUnchanged(file, storedText)
    return {
      text: serializeMarkdownNote(remote, text),
      modifiedAt: remote.updated_at,
    }
  })
  await device.rememberSynced(remote, text)
}

function assertUnchanged(file: MarkdownFileInfo, storedText: string | undefined) {
  if (storedText !== undefined) {
    const { content, metadata } = parseMarkdownNoteFile(storedText)
    if (
      content.trim() === file.text.trim() &&
      metadata.id === file.metadata.id &&
      metadata.title === file.metadata.title &&
      metadata.date === file.metadata.date &&
      metadata.version === file.metadata.version
    ) {
      return
    }
  }
  throw new LocalNoteChangedError(getLocalTitle(file))
}

const MAX_ATTEMPTS = 3

/** Syncs a note that exists on both sides without discarding either version. */
export async function syncExistingNote(
  client: MemoneoApiClient,
  device: NoteSyncDevice,
  file: MarkdownFileInfo,
  remote: Note,
  last: LastSyncedNote | undefined
): Promise<SyncDecision> {
  let current = remote

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const decision = await decideSync(device, file, current, last)

    if (decision === "upload") {
      try {
        await uploadNoteContent(client, device, file, current)
        return decision
      } catch (error) {
        if (!isVersionConflict(error)) throw error
      }

      // Another device was faster. Decide again with its version.
      const { data, error } = await client.getNotes()
      if (error) throw error
      const latest = data?.find(note => note.id === remote.id)
      if (!latest) return "none"
      current = latest
      continue
    }

    if (decision === "conflict") {
      // Fail before making a copy that would already be outdated.
      await device.updateFile(file, storedText => {
        assertUnchanged(file, storedText)
        return undefined
      })
      // This must finish before the original is replaced, so an interruption
      // can leave an extra copy but never lose the text.
      await device.createConflictCopy(file, getConflictTitle(file))
    }
    if (decision !== "none") {
      await replaceFileContent(device, file, current)
    }
    return decision
  }

  throw new Error(
    `"${getLocalTitle(file)}" keeps changing on another device. Try again later.`
  )
}

function getConflictTitle(file: MarkdownFileInfo, now = new Date()) {
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, "0"))
    .join("-")
  return `${getLocalTitle(file)} (conflict ${date})`
}
