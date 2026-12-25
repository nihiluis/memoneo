import { createContext, useContext, type ReactNode } from "react"

import { usePlannerSync } from "@/lib/planner/usePlannerSync"
import type { Sync } from "@/lib/sync/state"

const SyncContext = createContext<Sync | null>(null)

export function SyncProvider({ children }: { children: ReactNode }) {
  return <SyncContext.Provider value={usePlannerSync()}>{children}</SyncContext.Provider>
}

export function useSync() {
  const sync = useContext(SyncContext)
  if (!sync) throw new Error("useSync must be used inside SyncProvider")
  return sync
}
