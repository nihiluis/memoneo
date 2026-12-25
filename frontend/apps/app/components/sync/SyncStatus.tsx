import { useRouter } from "expo-router"
import { Cloud, CloudAlert, CloudOff } from "lucide-react-native"
import { Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import type { SyncState } from "@/lib/sync/state"

import { useSync } from "./SyncProvider"

type SyncStatusProps = {
  section?: "notes" | "planner"
  /** Only the icon and title, for headers. */
  compact?: boolean
}

const SAVED_LOCALLY = "Changes are saved on this device"

const views: Record<SyncState, { title: string; detail?: string; Icon: typeof Cloud; color: string }> = {
  connected: { title: "Connected", Icon: Cloud, color: "#22c55e" },
  connecting: { title: "Connecting…", Icon: Cloud, color: "#a1a1aa" },
  signedOut: { title: "Not signed in", detail: SAVED_LOCALLY, Icon: CloudOff, color: "#a1a1aa" },
  sessionExpired: { title: "Session expired", detail: SAVED_LOCALLY, Icon: CloudAlert, color: "#f59e0b" },
  offline: { title: "Offline", detail: SAVED_LOCALLY, Icon: CloudOff, color: "#f59e0b" },
  unreachable: { title: "Can’t reach server", detail: SAVED_LOCALLY, Icon: CloudOff, color: "#f59e0b" },
  failed: { title: "Planner sync failed", detail: SAVED_LOCALLY, Icon: CloudAlert, color: "#f59e0b" },
}

/** Notes only sync on request, so being connected means something else for them. */
const connectedDetails = {
  notes: "Notes sync when you choose Sync",
  planner: "Planner syncs automatically",
}

export function SyncStatus({ section = "planner", compact = false }: SyncStatusProps) {
  const router = useRouter()
  const { state, isSyncing, retry } = useSync()
  const { title, detail = state === "connected" ? connectedDetails[section] : undefined, Icon, color } = views[state]

  const action =
    state === "signedOut" || state === "sessionExpired"
      ? { label: "Sign in", onPress: () => router.push("/auth/login") }
      : retry && (state === "unreachable" || state === "failed")
        ? { label: isSyncing ? "Retrying…" : "Retry", onPress: retry }
        : undefined

  return (
    <View className={compact ? "flex-row items-center gap-2" : "flex-row items-center gap-3 border-t border-border px-6 py-3"}>
      <Icon size={compact ? 16 : 20} color={color} />
      <View className={compact ? "" : "flex-1"}>
        <MText accessibilityLiveRegion="polite" className={compact ? "text-xs text-muted-foreground" : "text-sm"}>
          {title}
        </MText>
        {!compact && detail && <MText className="text-xs text-muted-foreground">{detail}</MText>}
      </View>
      {!compact && action && (
        <Pressable
          accessibilityRole="button"
          className="min-h-10 justify-center rounded-md px-3 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          disabled={isSyncing}
          onPress={action.onPress}
        >
          <MText className="text-sm font-medium">{action.label}</MText>
        </Pressable>
      )}
    </View>
  )
}
