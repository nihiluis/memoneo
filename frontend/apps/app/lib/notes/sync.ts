import {
  createApiClient,
  localNoteId,
  MarkdownFileInfo,
  type Note,
  type NoteFileData,
  type NoteInput,
} from "@memoneo/shared"
import { transferId, type TransferAction, type TransferNote } from "./transfer"
import { randomUUID } from "expo-crypto"

import enckey from "@/modules/enckey"
import { getApiUrl } from "@/lib/settings/urls"

import { loadNoteCache, saveNoteCache } from "./cache"
import {
  getDownloadOverwriteWarning,
  getUploadOverwriteWarning,
  type SingleNoteOverwriteWarning,
} from "./syncWarnings"
import {
  deleteLocalMarkdownFile,
  listLocalMarkdownFiles,
  writeLocalNote,
} from "./local"
import { md5HashText } from "./hash"

export type SyncAuth = {
  token: string
  userId: string
}

type SyncResult = {
  downloaded: number
  uploaded: number
  updatedLocal: number
  updatedRemote: number
}

export type SingleNoteSyncAction = "upload" | "sync"

export type { SingleNoteOverwriteWarning }

type SingleNoteSyncOptions = {
  confirmOverwrite?: (warning: SingleNoteOverwriteWarning) => Promise<boolean>
}

export async function downloadRemoteNotes(auth: SyncAuth, selectedIds?: ReadonlySet<string>): Promise<SyncResult> {
  const client = createApiClient(auth.token, getApiUrl(""))
  const remoteNotes = await getRemoteNotes(client)
  const localFiles = await listLocalMarkdownFiles()
  const localIds = new Set(localFiles.map(file => file.metadata.id).filter(Boolean))
  const cache = await loadNoteCache()
  let downloaded = 0

  for (const note of remoteNotes) {
    if (note.archived || localIds.has(note.id) || (selectedIds && !selectedIds.has(note.id))) {
      continue
    }

    await writeRemoteNoteToLocal(note)
    cache[note.id] = {
      lastMd5Hash: await md5HashText(await decryptRemoteNote(note)),
      lastSync: note.updated_at,
    }
    downloaded += 1
  }

  await saveNoteCache(cache)
  return { downloaded, uploaded: 0, updatedLocal: 0, updatedRemote: 0 }
}

export async function uploadLocalNotes(auth: SyncAuth, selectedIds?: ReadonlySet<string>): Promise<SyncResult> {
  const client = createApiClient(auth.token, getApiUrl(""))
  const localFiles = await listLocalMarkdownFiles()
  const cache = await loadNoteCache()
  let uploaded = 0

  for (const file of localFiles.filter(file => !file.metadata.id && (!selectedIds || selectedIds.has(transferId(file))))) {
    const id = randomUUID()
    const note = await localFileToNewNote(file, id, auth.userId)
    const { data, error } = await client.upsertNotes([note])
    if (error) {
      throw error
    }

    const inserted = data?.[0]
    if (!inserted) {
      throw new Error("Unable to upload local note")
    }

    const fileData = noteFileData(file, inserted.id)
    const { error: fileError } = await client.upsertNoteFiles([fileData])
    if (fileError) {
      throw fileError
    }

    await writeLocalNote(inserted, file.text, fileData)
    cache[inserted.id] = {
      lastMd5Hash: await md5HashText(file.text),
      lastSync: inserted.updated_at,
    }
    uploaded += 1
  }

  await saveNoteCache(cache)
  return { downloaded: 0, uploaded, updatedLocal: 0, updatedRemote: 0 }
}

export async function syncNotes(auth: SyncAuth, selectedIds?: ReadonlySet<string>): Promise<SyncResult> {
  const client = createApiClient(auth.token, getApiUrl(""))
  const result: SyncResult = {
    downloaded: 0,
    uploaded: 0,
    updatedLocal: 0,
    updatedRemote: 0,
  }

  const downloadResult = await downloadRemoteNotes(auth, selectedIds)
  result.downloaded += downloadResult.downloaded

  const uploadResult = await uploadLocalNotes(auth, selectedIds)
  result.uploaded += uploadResult.uploaded

  const remoteNotes = await getRemoteNotes(client)
  const remoteById = new Map(remoteNotes.map(note => [note.id, note]))
  const localFiles = await listLocalMarkdownFiles()
  const cache = await loadNoteCache()
  const localUpdatedIds = new Set<string>()

  for (const file of localFiles) {
    if (selectedIds && !selectedIds.has(transferId(file))) continue
    const id = file.metadata.id
    if (!id) {
      continue
    }

    const remote = remoteById.get(id)
    if (!remote) {
      continue
    }

    const localHash = await md5HashText(file.text)
    const lastHash = cache[id]?.lastMd5Hash ?? ""
    let hasLocalContentChange = localHash !== lastHash

    if (!lastHash) {
      const remoteBody = await decryptRemoteNote(remote)
      hasLocalContentChange = localHash !== (await md5HashText(remoteBody))
    }

    const locationChanged =
      file.fileName !== remote.file?.title || file.path !== remote.file?.path

    if (hasLocalContentChange || locationChanged) {
      const nextVersion = remote.version + (hasLocalContentChange ? 1 : 0)
      const nextRemote = {
        ...remote,
        title: file.metadata.title ?? file.fileName,
        date: file.metadata.date ?? remote.date,
        version: nextVersion,
      }

      if (hasLocalContentChange) {
        const encrypted = await enckey.encryptText(file.text)
        const { data, error } = await client.updateNote(remote.id, {
          title: nextRemote.title,
          body: encrypted.substring(16),
          body_iv: encrypted.substring(0, 16),
          date: nextRemote.date,
          version: nextVersion,
        })
        if (error) {
          throw error
        }
        if (!data) {
          throw new Error("Unable to update remote note")
        }

        await writeLocalNote(data, file.text, noteFileData(file, remote.id))
        cache[id] = {
          lastMd5Hash: localHash,
          lastSync: data.updated_at,
        }
      }

      if (locationChanged) {
        const { error } = await client.upsertNoteFiles([
          noteFileData(file, remote.id),
        ])
        if (error) {
          throw error
        }
      }

      localUpdatedIds.add(id)
      result.updatedRemote += 1
    }
  }

  for (const file of localFiles) {
    if (selectedIds && !selectedIds.has(transferId(file))) continue
    const id = file.metadata.id
    if (!id || localUpdatedIds.has(id)) {
      continue
    }

    const remote = remoteById.get(id)
    if (!remote?.file || remote.version <= (file.metadata.version ?? 0)) {
      continue
    }

    await writeRemoteNoteToLocal(remote)
    if (file.fileName !== remote.file.title || file.path !== remote.file.path) {
      await deleteLocalMarkdownFile(file)
    }
    cache[id] = {
      lastMd5Hash: await md5HashText(await decryptRemoteNote(remote)),
      lastSync: remote.updated_at,
    }
    result.updatedLocal += 1
  }

  await saveNoteCache(cache)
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
  const client = createApiClient(auth.token, getApiUrl(""))
  const localFiles = await listLocalMarkdownFiles()
  const file = findLocalFileForNote(localFiles, note)
  if (!file) {
    throw new Error("Unable to find the local markdown file for this note.")
  }

  const cache = await loadNoteCache()
  const remoteNotes = await getRemoteNotes(client)
  const remoteId = file.metadata.id
  const remote = remoteId
    ? remoteNotes.find(remoteNote => remoteNote.id === remoteId)
    : undefined

  if (!remoteId || !remote) {
    const uploaded = await uploadNewLocalFile(client, file, auth.userId, remoteId)
    cache[uploaded.id] = {
      lastMd5Hash: await md5HashText(file.text),
      lastSync: uploaded.updated_at,
    }
    await saveNoteCache(cache)
    return { downloaded: 0, uploaded: 1, updatedLocal: 0, updatedRemote: 0 }
  }

  const localHash = await md5HashText(file.text)
  const hasLocalContentChange = await hasLocalContentChanged(
    file,
    remote,
    cache[remote.id],
    localHash
  )
  const locationChanged =
    file.fileName !== remote.file?.title || file.path !== remote.file?.path
  const shouldUpload =
    action === "upload" || hasLocalContentChange || locationChanged

  if (shouldUpload) {
    const warning = getUploadOverwriteWarning(remote, file, cache[remote.id])
    if (warning && !(await confirmOverwrite(options, warning))) {
      return { downloaded: 0, uploaded: 0, updatedLocal: 0, updatedRemote: 0 }
    }

    const uploaded = await uploadExistingLocalFile(
      client,
      file,
      remote,
      action === "upload" || hasLocalContentChange
    )
    cache[uploaded.id] = {
      lastMd5Hash: localHash,
      lastSync: uploaded.updated_at,
    }
    await saveNoteCache(cache)
    return { downloaded: 0, uploaded: 0, updatedLocal: 0, updatedRemote: 1 }
  }

  if (remote.file && remote.version > (file.metadata.version ?? 0)) {
    const warning = getDownloadOverwriteWarning(remote, file, cache[remote.id])
    if (warning && !(await confirmOverwrite(options, warning))) {
      return { downloaded: 0, uploaded: 0, updatedLocal: 0, updatedRemote: 0 }
    }

    await writeRemoteNoteToLocal(remote)
    cache[remote.id] = {
      lastMd5Hash: await md5HashText(await decryptRemoteNote(remote)),
      lastSync: remote.updated_at,
    }
    await saveNoteCache(cache)
    return { downloaded: 0, uploaded: 0, updatedLocal: 1, updatedRemote: 0 }
  }

  return { downloaded: 0, uploaded: 0, updatedLocal: 0, updatedRemote: 0 }
}

async function getRemoteNotes(client: ReturnType<typeof createApiClient>) {
  const { data, error } = await client.getNotes()
  if (error) {
    throw error
  }
  return data ?? []
}

async function uploadNewLocalFile(
  client: ReturnType<typeof createApiClient>,
  file: MarkdownFileInfo,
  userId: string,
  existingId?: string
) {
  const id = existingId ?? randomUUID()
  const note = await localFileToNewNote(file, id, userId)
  const { data, error } = await client.upsertNotes([note])
  if (error) {
    throw error
  }

  const inserted = data?.[0]
  if (!inserted) {
    throw new Error("Unable to upload local note")
  }

  const fileData = noteFileData(file, inserted.id)
  const { error: fileError } = await client.upsertNoteFiles([fileData])
  if (fileError) {
    throw fileError
  }

  await writeLocalNote(inserted, file.text, fileData)
  return inserted
}

async function uploadExistingLocalFile(
  client: ReturnType<typeof createApiClient>,
  file: MarkdownFileInfo,
  remote: Note,
  hasLocalContentChange: boolean
) {
  const fileData = noteFileData(file, remote.id)
  let uploaded = remote

  if (hasLocalContentChange) {
    const encrypted = await enckey.encryptText(file.text)
    const { data, error } = await client.updateNote(remote.id, {
      title: file.metadata.title ?? file.fileName,
      body: encrypted.substring(16),
      body_iv: encrypted.substring(0, 16),
      date: file.metadata.date ?? remote.date,
      version: remote.version + 1,
    })
    if (error) {
      throw error
    }
    if (!data) {
      throw new Error("Unable to update remote note")
    }
    uploaded = data
  }

  const { error } = await client.upsertNoteFiles([fileData])
  if (error) {
    throw error
  }

  await writeLocalNote(uploaded, file.text, fileData)
  return uploaded
}

async function hasLocalContentChanged(
  file: MarkdownFileInfo,
  remote: Note,
  cacheEntry: { lastMd5Hash?: string } | undefined,
  localHash: string
) {
  const lastHash = cacheEntry?.lastMd5Hash ?? ""
  if (lastHash) {
    return localHash !== lastHash
  }

  const remoteBody = await decryptRemoteNote(remote)
  return localHash !== (await md5HashText(remoteBody))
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

async function localFileToNewNote(
  file: MarkdownFileInfo,
  id: string,
  userId: string
): Promise<NoteInput> {
  const title = file.metadata.title ?? file.fileName
  const date = file.metadata.date ?? file.modifiedTime.toISOString()
  const encrypted = await enckey.encryptText(file.text)

  return {
    id,
    body: encrypted.substring(16),
    body_iv: encrypted.substring(0, 16),
    title,
    date,
    archived: false,
    version: 1,
    user_id: userId,
  }
}

async function writeRemoteNoteToLocal(note: Note) {
  const body = await decryptRemoteNote(note)
  await writeLocalNote(note, body, {
    title: note.file?.title ?? note.title,
    path: note.file?.path ?? "",
    note_id: note.id,
  })
}

async function decryptRemoteNote(note: Pick<Note, "body" | "body_iv">) {
  return enckey.decryptText(note.body, note.body_iv)
}

function noteFileData(file: MarkdownFileInfo, noteId: string): NoteFileData {
  return {
    title: file.fileName,
    path: file.path,
    note_id: noteId,
  }
}

export async function listTransferNotes(auth: SyncAuth, action: TransferAction) {
  const { getTransferNotes } = await import("./transfer")
  const [files, remote] = await Promise.all([
    listLocalMarkdownFiles(),
    getRemoteNotes(createApiClient(auth.token, getApiUrl(""))),
  ])
  return getTransferNotes(action, files, remote)
}

export async function readTransferNote(note: TransferNote) {
  return note.source === "local"
    ? note.body
    : decryptRemoteNote({ body: note.body, body_iv: note.bodyIv })
}
