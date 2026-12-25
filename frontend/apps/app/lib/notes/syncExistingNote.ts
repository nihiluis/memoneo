import {
  isVersionConflict,
  type MarkdownFileInfo,
  type Note,
} from "@memoneo/shared"

import { type LocalNoteCache, saveNoteCache } from "./cache"
import { md5HashText } from "./hash"
import { createLocalNote, writeLocalNote } from "./local"
import {
  type ApiClient,
  decryptRemoteNote,
  getRemoteNotes,
  noteFileData,
  uploadContent,
  uploadLocation,
} from "./remoteNotes"
import { decideSync, getLocalTitle, type SyncDecision } from "./syncDecision"

const MAX_ATTEMPTS = 3

/**
 * Records what was synced, so later syncs can tell local edits apart. Saved
 * after every note, because a later note can fail and stop the sync.
 */
export async function rememberSyncedNote(
  cache: LocalNoteCache,
  note: Note,
  text: string
) {
  cache[note.id] = {
    lastMd5Hash: await md5HashText(text.trim()),
    lastSync: note.updated_at,
    lastTitle: note.title,
  }
  await saveNoteCache(cache)
}

/** Syncs a note that exists on both sides without discarding either version. */
export async function syncExistingNote(
  client: ApiClient,
  file: MarkdownFileInfo,
  remote: Note,
  cache: LocalNoteCache
): Promise<SyncDecision> {
  let current = remote

  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const decision = await decideSync(file, current, cache[current.id], () =>
      decryptRemoteNote(current)
    )

    if (decision === "upload") {
      try {
        const uploaded = await uploadContent(client, file, current)
        await rememberSyncedNote(cache, uploaded, file.text)
        return decision
      } catch (error) {
        if (!isVersionConflict(error)) throw error
      }

      // Another device was faster. Decide again with its version.
      const latest = (await getRemoteNotes(client)).find(
        note => note.id === remote.id
      )
      if (!latest) return "none"
      current = latest
      continue
    }

    if (decision === "conflict") {
      await saveConflictCopy(file)
    }
    if (decision !== "none") {
      await replaceLocalContent(file, current, cache)
    }
    return decision
  }

  throw new Error(
    `"${getLocalTitle(file)}" keeps changing on another device. Try again later.`
  )
}

/**
 * Writes the remote content into the local file, keeping the file's location.
 * Discards local edits, so they must be saved elsewhere or confirmed first.
 */
export async function replaceLocalContent(
  file: MarkdownFileInfo,
  remote: Note,
  cache: LocalNoteCache
) {
  const text = await decryptRemoteNote(remote)
  await writeLocalNote(remote, text, noteFileData(file, remote.id))
  await rememberSyncedNote(cache, remote, text)
}

/** Uploads the file's folder and name if they differ from the remote ones. */
export async function syncLocation(
  client: ApiClient,
  file: MarkdownFileInfo,
  remote: Note
) {
  if (file.fileName === remote.file?.title && file.path === remote.file?.path) {
    return false
  }
  await uploadLocation(client, noteFileData(file, remote.id))
  return true
}

/**
 * Keeps the local version as a new note without a remote ID, which the next
 * sync uploads. This must finish before the original file is replaced, so that
 * an interruption can leave an extra copy but never lose the text.
 */
async function saveConflictCopy(file: MarkdownFileInfo) {
  const now = new Date()
  const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
    .map(part => String(part).padStart(2, "0"))
    .join("-")
  await createLocalNote(
    `${getLocalTitle(file)} (conflict ${date})`,
    file.text,
    file.path
  )
}
