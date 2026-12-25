import { useAtomValue } from "jotai"
import { useRouter } from "expo-router"
import { LogIn } from "lucide-react-native"
import { authAtom } from "@/lib/auth/state"
import { useI18n } from "@/lib/i18n"
import { DrawerAction } from "./DrawerAction"
import { useAppDrawer } from "./appDrawerContext"
import { NoteBin } from "./NoteBin"
import { View } from "react-native"

import { selectedFolderIdAtom } from "@/lib/notes/state"

import { DownloadDrawerAction } from "./actions/DownloadDrawerAction"
import { NewFolderDrawerAction } from "./actions/NewFolderDrawerAction"
import { NewNoteDrawerAction } from "./actions/NewNoteDrawerAction"
import { SettingsDrawerAction } from "./actions/SettingsDrawerAction"
import { SyncDrawerAction } from "./actions/SyncDrawerAction"
import { UploadDrawerAction } from "./actions/UploadDrawerAction"
import type { TransferAction } from "@/lib/notes/transfer"

export function DrawerActions() {
  const { t } = useI18n()
  const auth = useAtomValue(authAtom)
  const router = useRouter()
  const { closeDrawer } = useAppDrawer()
  const selectedFolderId = useAtomValue(selectedFolderIdAtom)
  const isSyncing = false
  const runSyncAction = (action: TransferAction) => {
    closeDrawer()
    router.push({ pathname: "/transfer", params: { action } })
  }

  return (
    <NoteBin>
      <View className="mt-2 flex-row gap-2">
        <NewNoteDrawerAction folderId={selectedFolderId} />
        <NewFolderDrawerAction folderId={selectedFolderId} />
        <SettingsDrawerAction />
      </View>
      <View className="mt-2 flex-row gap-2">
        {auth.isAuthenticated ? (
          <>
            <UploadDrawerAction
              disabled={isSyncing}
              onPress={() => runSyncAction("upload")}
            />
            <SyncDrawerAction
              disabled={isSyncing}
              onPress={() => runSyncAction("sync")}
            />
            <DownloadDrawerAction
              disabled={isSyncing}
              onPress={() => runSyncAction("download")}
            />
          </>
        ) : (
          <DrawerAction
            icon={<LogIn size={18} color="#8b8b97" />}
            label={t("drawer.loginToSync")}
            onPress={() => {
              closeDrawer()
              router.push("/auth/login")
            }}
          />
        )}
      </View>
    </NoteBin>
  )
}
