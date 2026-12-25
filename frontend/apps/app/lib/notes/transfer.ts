import { localNoteId, type MarkdownFileInfo, type Note } from "@memoneo/shared"
import { t } from "@/lib/i18n"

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
  const parts = [t("transfer.completedSummary", { uploaded, downloaded })]
  if (result.conflicts) {
    parts.push(
      result.conflicts === 1
        ? t("transfer.conflicts.one")
        : t("transfer.conflicts.other", { count: result.conflicts })
    )
  }
  if (result.skipped) {
    parts.push(
      result.skipped === 1
        ? t("transfer.skipped.one")
        : t("transfer.skipped.other", { count: result.skipped })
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
