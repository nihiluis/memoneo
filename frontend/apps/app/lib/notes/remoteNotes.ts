import { t } from "@/lib/i18n"
import {
  createApiClient,
  hasSameLocation,
  markFileUploaded,
  type MarkdownFileInfo,
  type Note,
  type NoteFileData,
  type NoteInput,
  type NoteSyncDevice,
} from "@memoneo/shared"
import { randomUUID } from "expo-crypto"

import enckey from "@/modules/enckey"
import { getApiUrl } from "@/lib/settings/urls"

import { type LocalNoteCache, saveNoteCache } from "./cache"
import { md5HashText } from "./hash"
import { createLocalNote, updateLocalFile } from "./local"
import type { SyncAuth } from "./syncTypes"

export type ApiClient = ReturnType<typeof createApiClient>

export function createNotesClient(auth: SyncAuth) {
  return createApiClient(auth.token, getApiUrl(""))
}

export async function getRemoteNotes(client: ApiClient) {
  const { data, error } = await client.getNotes()
  if (error) {
    throw error
  }
  return data ?? []
}

export async function decryptRemoteNote(note: Pick<Note, "body" | "body_iv">) {
  return enckey.decryptText(note.body, note.body_iv)
}

async function encryptBody(text: string) {
  const encrypted = await enckey.encryptText(text)
  return { body: encrypted.substring(16), body_iv: encrypted.substring(0, 16) }
}

export function createSyncDevice(cache: LocalNoteCache): NoteSyncDevice {
  return {
    hashText: md5HashText,
    encrypt: encryptBody,
    decrypt: decryptRemoteNote,
    createConflictCopy: (file, title) =>
      createLocalNote(title, file.text, file.path),
    updateFile: updateLocalFile,
    // Saved after every note, because a later note can fail and stop the sync.
    async rememberSynced(note, text) {
      cache[note.id] = {
        lastMd5Hash: await md5HashText(text.trim()),
        lastSync: note.updated_at,
        lastTitle: note.title,
      }
      await saveNoteCache(cache)
    },
  }
}

/** Uploads a local file as a new note and saves the note's ID in the file. */
export async function uploadNewFile(
  client: ApiClient,
  device: NoteSyncDevice,
  file: MarkdownFileInfo,
  userId: string,
  id: string = randomUUID()
) {
  const note: NoteInput = {
    id,
    ...(await encryptBody(file.text)),
    title: file.metadata.title ?? file.fileName,
    date: file.metadata.date ?? file.modifiedTime.toISOString(),
    archived: false,
    version: 1,
    user_id: userId,
  }
  const { data, error } = await client.upsertNotes([note])
  if (error) {
    throw error
  }

  const inserted = data?.[0]
  if (!inserted) {
    throw new Error(t("sync.uploadLocalFailed"))
  }

  await uploadLocation(client, getLocation(file, inserted.id))
  await markFileUploaded(device, file, inserted)
  await device.rememberSynced(inserted, file.text)
}

/** Uploads the file's folder and name if they differ from the remote ones. */
export async function syncLocation(
  client: ApiClient,
  file: MarkdownFileInfo,
  remote: Note
) {
  if (hasSameLocation(file, remote)) {
    return false
  }
  await uploadLocation(client, getLocation(file, remote.id))
  return true
}

function getLocation(file: MarkdownFileInfo, noteId: string): NoteFileData {
  return { title: file.fileName, path: file.path, note_id: noteId }
}

async function uploadLocation(client: ApiClient, location: NoteFileData) {
  const { error } = await client.upsertNoteFiles([location])
  if (error) {
    throw error
  }
}
