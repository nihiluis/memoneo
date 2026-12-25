import { useRouter } from "expo-router"
import { Cloud, CloudAlert, CloudOff } from "lucide-react-native"
import { Pressable, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { useI18n, type TranslationKey } from "@/lib/i18n"
import type { SyncState } from "@/lib/sync/state"

import { useSync } from "./SyncProvider"

type SyncStatusProps = {
  section?: "notes" | "planner"
  /** Only the icon and title, for headers. */
  compact?: boolean
}

const views: Record<SyncState, { titleKey: TranslationKey; detailKey?: TranslationKey; Icon: typeof Cloud; color: string }> = {
  connected: { titleKey: "sync.connected", Icon: Cloud, color: "#22c55e" },
  connecting: { titleKey: "sync.connecting", Icon: Cloud, color: "#a1a1aa" },
  signedOut: { titleKey: "sync.signedOut", detailKey: "sync.savedLocally", Icon: CloudOff, color: "#a1a1aa" },
  sessionExpired: { titleKey: "sync.sessionExpired", detailKey: "sync.savedLocally", Icon: CloudAlert, color: "#f59e0b" },
  offline: { titleKey: "sync.offline", detailKey: "sync.savedLocally", Icon: CloudOff, color: "#f59e0b" },
  unreachable: { titleKey: "sync.unreachable", detailKey: "sync.savedLocally", Icon: CloudOff, color: "#f59e0b" },
  failed: { titleKey: "sync.failed", detailKey: "sync.savedLocally", Icon: CloudAlert, color: "#f59e0b" },
}

/** Notes only sync on request, so being connected means something else for them. */
const connectedDetailKeys: Record<"notes" | "planner", TranslationKey> = {
  notes: "sync.notesConnectedDetail",
  planner: "sync.plannerConnectedDetail",
}

export function SyncStatus({ section = "planner", compact = false }: SyncStatusProps) {
  const router = useRouter()
  const { t } = useI18n()
  const { state, isSyncing, retry } = useSync()
  const { titleKey, detailKey = state === "connected" ? connectedDetailKeys[section] : undefined, Icon, color } = views[state]
  const title = t(titleKey)
  const detail = detailKey ? t(detailKey) : undefined

  const action =
    state === "signedOut" || state === "sessionExpired"
      ? { label: t("auth.signIn"), onPress: () => router.push("/auth/login") }
      : retry && (state === "unreachable" || state === "failed")
        ? { label: isSyncing ? t("sync.retrying") : t("common.retry"), onPress: retry }
        : undefined

  return (
    <View className={compact ? "flex-row items-center gap-2" : "flex-row items-center gap-3 px-6 pb-3 pt-1"}>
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
