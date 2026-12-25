import type { MarkdownFileInfo, Note } from "@memoneo/shared"
import { t } from "@/lib/i18n"

export type SingleNoteOverwriteWarning = {
  title: string
  message: string
  confirmText: string
}

export function getUploadOverwriteWarning(
  remote: Note,
  file: MarkdownFileInfo,
  cacheEntry?: { lastSync?: string }
): SingleNoteOverwriteWarning | null {
  const localVersion = file.metadata.version ?? 0
  if (
    remote.version <= localVersion &&
    !isAfter(remote.updated_at, cacheEntry?.lastSync)
  ) {
    return null
  }

  return {
    title: t("sync.overwriteRemoteTitle"),
    message: t("sync.overwriteRemoteMessage"),
    confirmText: t("sync.overwriteRemoteConfirm"),
  }
}

export function getDownloadOverwriteWarning(
  remote: Note,
  file: MarkdownFileInfo,
  cacheEntry?: { lastSync?: string }
): SingleNoteOverwriteWarning | null {
  if (
    !isAfter(file.modifiedTime.toISOString(), cacheEntry?.lastSync) &&
    !isAfter(file.modifiedTime.toISOString(), remote.updated_at)
  ) {
    return null
  }

  return {
    title: t("sync.overwriteLocalTitle"),
    message: t("sync.overwriteLocalMessage"),
    confirmText: t("sync.overwriteLocalConfirm"),
  }
}

function isAfter(value: string | undefined, reference: string | undefined) {
  if (!value || !reference) {
    return false
  }

  return new Date(value).getTime() > new Date(reference).getTime()
}
