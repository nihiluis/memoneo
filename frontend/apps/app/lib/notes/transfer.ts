import { localNoteId, type MarkdownFileInfo, type Note } from "@memoneo/shared"

import type { SyncResult } from "./syncTypes"

export type TransferAction = "upload" | "download" | "sync"
export type TransferNote = {
  id: string
  title: string
  path: string
  body: string
} & ({ source: "local" } | { source: "remote"; bodyIv: string })
export const transferId = (file: MarkdownFileInfo) =>
  file.metadata.id || localNoteId(file)

export function describeSyncResult(result: SyncResult) {
  const uploaded = result.uploaded + result.updatedRemote
  const downloaded = result.downloaded + result.updatedLocal
  const parts = [`Completed: ${uploaded} uploaded, ${downloaded} downloaded.`]
  if (result.conflicts) {
    parts.push(
      result.conflicts === 1
        ? "1 note was edited on two devices. Your version was saved next to it as a conflict copy."
        : `${result.conflicts} notes were edited on two devices. Your versions were saved next to them as conflict copies.`
    )
  }
  if (result.skipped) {
    parts.push(
      result.skipped === 1
        ? "1 note was changed while it was syncing. Your changes were kept. Sync again to finish."
        : `${result.skipped} notes were changed while they were syncing. Your changes were kept. Sync again to finish.`
    )
  }
  return parts.join(" ")
}

export function getTransferNotes(
  action: TransferAction,
  files: MarkdownFileInfo[],
  remote: Note[]
): TransferNote[] {
  const localIds = new Set(files.map(transferId))
  const local =
    action === "download"
      ? []
      : files
          .filter(file => action === "sync" || !file.metadata.id)
          .map((file): TransferNote => ({
            id: transferId(file),
            title: file.metadata.title || file.fileName,
            path: file.path,
            source: "local",
            body: file.text,
          }))
  const missing =
    action === "upload"
      ? []
      : remote
          .filter(note => !note.archived && !localIds.has(note.id))
          .map((note): TransferNote => ({
            id: note.id,
            title: note.title,
            path: note.file?.path || "",
            source: "remote",
            body: note.body,
            bodyIv: note.body_iv,
          }))
  return [...local, ...missing].sort((a, b) => a.title.localeCompare(b.title))
}
