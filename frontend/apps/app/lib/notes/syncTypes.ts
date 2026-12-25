export type SyncAuth = {
  token: string
  userId: string
}

export type SyncResult = {
  downloaded: number
  uploaded: number
  updatedLocal: number
  updatedRemote: number
  /** Notes changed on both sides, whose local version was kept as a copy. */
  conflicts: number
}

export function syncResult(counts: Partial<SyncResult> = {}): SyncResult {
  return {
    downloaded: 0,
    uploaded: 0,
    updatedLocal: 0,
    updatedRemote: 0,
    conflicts: 0,
    ...counts,
  }
}
