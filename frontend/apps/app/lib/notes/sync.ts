import {
  isVersionConflict,
  localNoteId,
  type MarkdownFileInfo,
  type Note,
} from "@memoneo/shared"

import { loadNoteCache } from "./cache"
import { sanitizeFileSegment } from "./fileSegment"
import { listLocalMarkdownFiles, writeLocalNote } from "./local"
import {
  createNotesClient,
  decryptRemoteNote,
  getRemoteNotes,
  uploadContent,
  uploadNewFile,
} from "./remoteNotes"
import { decideSync } from "./syncDecision"
import {
  rememberSyncedNote,
  replaceLocalContent,
  syncExistingNote,
  syncLocation,
} from "./syncExistingNote"
import { type SyncAuth, syncResult, type SyncResult } from "./syncTypes"
import {
  getDownloadOverwriteWarning,
  getUploadOverwriteWarning,
  type SingleNoteOverwriteWarning,
} from "./syncWarnings"
import { transferId, type TransferAction, type TransferNote } from "./transfer"

export type SingleNoteSyncAction = "upload" | "sync"

export type { SingleNoteOverwriteWarning, SyncAuth }

type SingleNoteSyncOptions = {
  confirmOverwrite?: (warning: SingleNoteOverwriteWarning) => Promise<boolean>
}

export async function downloadRemoteNotes(
  auth: SyncAuth,
  selectedIds?: ReadonlySet<string>
): Promise<SyncResult> {
  const remoteNotes = await getRemoteNotes(createNotesClient(auth))
  const localFiles = await listLocalMarkdownFiles()
  const localIds = new Set(localFiles.map(file => file.metadata.id).filter(Boolean))
  const usedLocations = new Set(
    localFiles.map(file => locationKey(file.path, file.fileName))
  )
  const cache = await loadNoteCache()
  let downloaded = 0

  for (const note of remoteNotes) {
    if (note.archived || localIds.has(note.id) || (selectedIds && !selectedIds.has(note.id))) {
      continue
    }

    const text = await decryptRemoteNote(note)
    const path = note.file?.path ?? ""
    const title = getFreeFileTitle(usedLocations, path, note.file?.title ?? note.title)
    await writeLocalNote(note, text, { title, path, note_id: note.id })
    usedLocations.add(locationKey(path, title))
    await rememberSyncedNote(cache, note, text)
    downloaded += 1
  }

  return syncResult({ downloaded })
}

export async function uploadLocalNotes(
  auth: SyncAuth,
  selectedIds?: ReadonlySet<string>
): Promise<SyncResult> {
  const client = createNotesClient(auth)
  const localFiles = await listLocalMarkdownFiles()
  const cache = await loadNoteCache()
  let uploaded = 0

  for (const file of localFiles) {
    if (file.metadata.id || (selectedIds && !selectedIds.has(transferId(file)))) {
      continue
    }

    const inserted = await uploadNewFile(client, file, auth.userId)
    await rememberSyncedNote(cache, inserted, file.text)
    uploaded += 1
  }

  return syncResult({ uploaded })
}

export async function syncNotes(
  auth: SyncAuth,
  selectedIds?: ReadonlySet<string>
): Promise<SyncResult> {
  const client = createNotesClient(auth)
  const { downloaded } = await downloadRemoteNotes(auth, selectedIds)
  const { uploaded } = await uploadLocalNotes(auth, selectedIds)
  const result = syncResult({ downloaded, uploaded })

  const remoteNotes = await getRemoteNotes(client)
  const remoteById = new Map(remoteNotes.map(note => [note.id, note]))
  const localFiles = await listLocalMarkdownFiles()
  const cache = await loadNoteCache()

  for (const file of localFiles) {
    if (selectedIds && !selectedIds.has(transferId(file))) continue
    const remote = file.metadata.id && remoteById.get(file.metadata.id)
    if (!remote) {
      continue
    }

    const decision = await syncExistingNote(client, file, remote, cache)
    const movedRemote = await syncLocation(client, file, remote)

    if (decision === "conflict") {
      result.conflicts += 1
    } else if (decision === "download") {
      result.updatedLocal += 1
    } else if (decision === "upload" || movedRemote) {
      result.updatedRemote += 1
    }
  }

  return result
}

export async function uploadLocalNote(
  auth: SyncAuth,
  note: Note,
  options: SingleNoteSyncOptions = {}
): Promise<SyncResult> {
  return syncLocalNote(auth, note, "upload", options)
}

export async function syncLocalNote(
  auth: SyncAuth,
  note: Note,
  action: SingleNoteSyncAction = "sync",
  options: SingleNoteSyncOptions = {}
): Promise<SyncResult> {
  const client = createNotesClient(auth)
  const localFiles = await listLocalMarkdownFiles()
  const file = findLocalFileForNote(localFiles, note)
  if (!file) {
    throw new Error("Unable to find the local markdown file for this note.")
  }

  const cache = await loadNoteCache()
  const remoteId = file.metadata.id
  const remoteNotes = await getRemoteNotes(client)
  const remote = remoteNotes.find(remoteNote => remoteNote.id === remoteId)

  if (!remote) {
    const uploaded = await uploadNewFile(client, file, auth.userId, remoteId)
    await rememberSyncedNote(cache, uploaded, file.text)
    return syncResult({ uploaded: 1 })
  }

  const cacheEntry = cache[remote.id]
  const decision = await decideSync(file, remote, cacheEntry, () =>
    decryptRemoteNote(remote)
  )

  if (action === "upload" || decision === "upload" || decision === "conflict") {
    const warning = getUploadOverwriteWarning(remote, file, cacheEntry)
    if (warning && !(await confirmOverwrite(options, warning))) {
      return syncResult()
    }

    try {
      const uploaded = await uploadContent(client, file, remote)
      await rememberSyncedNote(cache, uploaded, file.text)
    } catch (error) {
      if (!isVersionConflict(error)) throw error
      // The user only agreed to overwrite the version we compared with.
      throw new Error(
        "This note was just changed on another device. Nothing was overwritten. Sync it again to use the latest version."
      )
    }
    await syncLocation(client, file, remote)
    return syncResult({ updatedRemote: 1 })
  }

  if (decision === "download") {
    const warning = getDownloadOverwriteWarning(remote, file, cacheEntry)
    if (warning && !(await confirmOverwrite(options, warning))) {
      return syncResult()
    }
  }
  if (decision !== "none") {
    await replaceLocalContent(file, remote, cache)
  }

  const movedRemote = await syncLocation(client, file, remote)
  return decision === "download"
    ? syncResult({ updatedLocal: 1 })
    : syncResult({ updatedRemote: movedRemote ? 1 : 0 })
}

function findLocalFileForNote(files: MarkdownFileInfo[], note: Note) {
  return files.find(file => {
    if (file.metadata.id && file.metadata.id === note.id) {
      return true
    }
    return localNoteId(file) === note.id
  })
}

async function confirmOverwrite(
  options: SingleNoteSyncOptions,
  warning: SingleNoteOverwriteWarning
) {
  return options.confirmOverwrite ? options.confirmOverwrite(warning) : true
}

function locationKey(path: string, title: string) {
  return [...path.split("/").filter(Boolean), title]
    .map(sanitizeFileSegment)
    .join("/")
}

/** Avoids replacing the file of another note with the same folder and name. */
function getFreeFileTitle(
  usedLocations: ReadonlySet<string>,
  path: string,
  title: string
) {
  let free = title
  for (let i = 2; usedLocations.has(locationKey(path, free)); i++) {
    free = `${title} ${i}`
  }
  return free
}

export async function listTransferNotes(auth: SyncAuth, action: TransferAction) {
  const { getTransferNotes } = await import("./transfer")
  const [files, remote] = await Promise.all([
    listLocalMarkdownFiles(),
    getRemoteNotes(createNotesClient(auth)),
  ])
  return getTransferNotes(action, files, remote)
}

export async function readTransferNote(note: TransferNote) {
  return note.source === "local"
    ? note.body
    : decryptRemoteNote({ body: note.body, body_iv: note.bodyIv })
}
