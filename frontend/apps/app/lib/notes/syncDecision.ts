import type { MarkdownFileInfo, Note } from "@memoneo/shared"

import type { LocalNoteCache } from "./cache"
import { md5HashText } from "./hash"

/**
 * - `none`: both sides are the same version and nothing changed locally
 * - `upload`: only this device changed the note
 * - `download`: only the server has a newer version
 * - `adopt`: both changed to the same content, so only the version is outdated
 * - `conflict`: both changed to different content
 */
export type SyncDecision = "none" | "upload" | "download" | "adopt" | "conflict"

export function getLocalTitle(file: MarkdownFileInfo) {
  return (file.metadata.title ?? file.fileName).trim()
}

/**
 * Compares both sides with the last synced state: the version saved in the
 * local file, and the text hash and title saved in the cache.
 */
export async function decideSync(
  file: MarkdownFileInfo,
  remote: Note,
  cacheEntry: LocalNoteCache[string] | undefined,
  readRemoteText: () => Promise<string>
): Promise<SyncDecision> {
  const remoteIsNewer = remote.version > (file.metadata.version ?? 0)
  const title = getLocalTitle(file)
  const sameTitle = title === remote.title.trim()
  const hasSameText = async () =>
    file.text.trim() === (await readRemoteText()).trim()

  // Without a cached hash, different text counts as a local change: it may be
  // one, and treating it as unchanged could discard it.
  const textChanged = cacheEntry?.lastMd5Hash
    ? (await md5HashText(file.text)) !== cacheEntry.lastMd5Hash
    : !(await hasSameText())
  const titleChanged =
    cacheEntry?.lastTitle !== undefined
      ? title !== cacheEntry.lastTitle.trim()
      : !remoteIsNewer && !sameTitle

  if (!textChanged && !titleChanged) return remoteIsNewer ? "download" : "none"
  if (!remoteIsNewer) return "upload"
  return sameTitle && (await hasSameText()) ? "adopt" : "conflict"
}
