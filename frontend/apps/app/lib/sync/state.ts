export type SyncState =
  | "signedOut"
  | "sessionExpired"
  | "connecting"
  | "connected"
  | "offline"
  | "unreachable"
  | "failed"

export type Sync = {
  state: SyncState
  isSyncing: boolean
  /** Missing while there is no session to sync with. */
  retry?: () => void
}

type SyncInput = {
  hasToken: boolean
  isAuthenticated: boolean
  authError: string
  online: boolean
  /** Whether a sync has succeeded since signing in. */
  synced: boolean
  syncError: Error | null
}

export function getSyncState(input: SyncInput): SyncState {
  if (!input.hasToken) return input.authError ? "sessionExpired" : "signedOut"
  if (!input.online) return "offline"
  // A saved token without a session means that verifying it has not worked yet.
  if (!input.isAuthenticated) return input.authError ? "unreachable" : "connecting"
  if (input.syncError) return isNetworkError(input.syncError) ? "unreachable" : "failed"
  return input.synced ? "connected" : "connecting"
}

/** fetch rejects with a TypeError, which the API client wraps as the cause. */
function isNetworkError(error: Error) {
  return error.cause instanceof TypeError
}
