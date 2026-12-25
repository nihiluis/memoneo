import {
  createApiClient,
  type MarkdownFileInfo,
  type Note,
  type NoteFileData,
  type NoteInput,
} from "@memoneo/shared"
import { randomUUID } from "expo-crypto"

import enckey from "@/modules/enckey"
import { getApiUrl } from "@/lib/settings/urls"

import { writeLocalNote } from "./local"
import { getLocalTitle } from "./syncDecision"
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

export function noteFileData(file: MarkdownFileInfo, noteId: string): NoteFileData {
  return {
    title: file.fileName,
    path: file.path,
    note_id: noteId,
  }
}

/** Uploads a local file as a new note and saves the note's ID in the file. */
export async function uploadNewFile(
  client: ApiClient,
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
    throw new Error("Unable to upload local note")
  }

  const location = noteFileData(file, inserted.id)
  await uploadLocation(client, location)
  await writeLocalNote(inserted, file.text, location)
  return inserted
}

/**
 * Replaces the remote content with the local file's. The server rejects this
 * with a version conflict if the note is no longer the given `remote` version.
 */
export async function uploadContent(
  client: ApiClient,
  file: MarkdownFileInfo,
  remote: Note
) {
  const { data, error } = await client.updateNote(remote.id, {
    title: getLocalTitle(file),
    ...(await encryptBody(file.text)),
    date: file.metadata.date ?? remote.date,
    expected_version: remote.version,
    // Servers without expected_version support still need the new version.
    version: remote.version + 1,
  })
  if (error) {
    throw error
  }
  if (!data) {
    throw new Error("Unable to update remote note")
  }

  await writeLocalNote(data, file.text, noteFileData(file, remote.id))
  return data
}

export async function uploadLocation(client: ApiClient, location: NoteFileData) {
  const { error } = await client.upsertNoteFiles([location])
  if (error) {
    throw error
  }
}
