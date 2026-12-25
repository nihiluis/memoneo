import { onlineManager, useQuery } from "@tanstack/react-query"
import { useAtomValue, useStore } from "jotai"
import { useCallback, useEffect, useSyncExternalStore } from "react"
import { AppState, Platform } from "react-native"

import { authAtom, tokenAtom } from "@/lib/auth/state"
import { getSyncState, type Sync } from "@/lib/sync/state"

import { PLANNER_ITEMS_QUERY_KEY, PLANNER_SYNC_QUERY_KEY } from "./query"
import { syncPlanner } from "./sync"

const SYNC_INTERVAL_MS = 60_000

/** Keeps the planner in sync while signed in. Mount once; read the result with useSync. */
export function usePlannerSync(): Sync {
  const store = useStore()
  const auth = useAtomValue(authAtom)
  const token = useAtomValue(tokenAtom)
  const userId = auth.user.id
  const enabled = auth.isAuthenticated && !!token

  const online = useSyncExternalStore(
    listener => onlineManager.subscribe(listener),
    () => onlineManager.isOnline(),
    () => true
  )
  const { data: synced, error, isFetching, isPaused, refetch } = useQuery({
    queryKey: [...PLANNER_SYNC_QUERY_KEY, userId],
    queryFn: async ({ client }) => {
      try {
        await syncPlanner({
          token: store.get(tokenAtom),
          userId,
          isActive: () => store.get(authAtom).user.id === userId && !!store.get(tokenAtom),
        })
        return true
      } finally {
        await client.invalidateQueries({ queryKey: PLANNER_ITEMS_QUERY_KEY })
      }
    },
    enabled,
    // Having data from the start keeps the error visible while a retry is running.
    initialData: false,
    initialDataUpdatedAt: 1,
    refetchInterval: SYNC_INTERVAL_MS,
    retry: false,
  })

  useEffect(() => {
    // On web the query already refetches when the window regains focus.
    if (!enabled || Platform.OS === "web") return
    const subscription = AppState.addEventListener("change", state => {
      if (state === "active") void refetch()
    })
    return () => subscription.remove()
  }, [enabled, refetch])

  const retry = useCallback(() => void refetch(), [refetch])
  const state = getSyncState({
    hasToken: !!token,
    isAuthenticated: auth.isAuthenticated,
    authError: auth.error,
    online: online && !isPaused,
    synced,
    syncError: error,
  })
  return { state, isSyncing: isFetching, retry: enabled ? retry : undefined }
}
