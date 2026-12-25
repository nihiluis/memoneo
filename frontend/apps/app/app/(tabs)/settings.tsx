import { lockEncryption } from "@/lib/auth/lock"
import { Alert } from "@/lib/alert"
import { useAppDrawer } from "@/components/navigation/AppDrawer"
import { Button } from "@/components/reusables/Button"
import { MText } from "@/components/reusables/MText"
import { authAtom, tokenAtom } from "@/lib/auth/state"
import { resetNoteCache } from "@/lib/notes/cache"
import { deleteAllLocalNotes } from "@/lib/notes/local"
import { alwaysAnimateAtom } from "@/lib/motion"
import {
  LAST_OPENED_NOTE_KEY,
  NOTES_CACHE_QUERY_KEY,
  NOTES_LOCAL_QUERY_KEY,
} from "@/lib/notes/query"
import { selectedFolderIdAtom, selectedNoteIdAtom } from "@/lib/notes/state"
import AsyncStorage from "@react-native-async-storage/async-storage"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useRouter } from "expo-router"
import { useAtom, useAtomValue, useSetAtom } from "jotai"
import { ChevronRight, Menu } from "lucide-react-native"
import { Pressable, ScrollView, Switch, View } from "react-native"
import { useReducedMotion } from "react-native-reanimated"
import { SafeAreaView } from "@/components/ui/SafeAreaView"
import { DarkModeSettings } from "@/components/settings/DarkModeSettings"
import { LanguageSettings } from "@/components/settings/LanguageSettings"
import { useI18n } from "@/lib/i18n"

export default function SettingsScreen() {
  const { t } = useI18n()
  const auth = useAtomValue(authAtom)
  const setAuth = useSetAtom(authAtom)
  const setToken = useSetAtom(tokenAtom)
  const setSelectedFolderId = useSetAtom(selectedFolderIdAtom)
  const setSelectedNoteId = useSetAtom(selectedNoteIdAtom)
  const { openDrawer } = useAppDrawer()
  const router = useRouter()
  const queryClient = useQueryClient()
  const systemReducesMotion = useReducedMotion()
  const [alwaysAnimate, setAlwaysAnimate] = useAtom(alwaysAnimateAtom)

  function signOff() {
    lockEncryption()
    setToken("")
    setAuth({
      isAuthenticated: false,
      isLoading: false,
      user: { id: "", mail: "" },
      enckey: null,
      error: "",
    })
  }

  const resetLocalDataMutation = useMutation({
    mutationFn: async () => {
      await deleteAllLocalNotes()
      await Promise.all([
        resetNoteCache(),
        AsyncStorage.removeItem(LAST_OPENED_NOTE_KEY),
      ])
    },
    onSuccess: async () => {
      setSelectedNoteId("")
      setSelectedFolderId("")
      queryClient.setQueryData(NOTES_LOCAL_QUERY_KEY, [])
      queryClient.setQueryData(NOTES_CACHE_QUERY_KEY, {})
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: NOTES_LOCAL_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: NOTES_CACHE_QUERY_KEY }),
      ])
      Alert.alert(
        t("settings.resetDoneTitle"),
        t("settings.resetDoneMessage")
      )
    },
    onError: error => {
      Alert.alert(
        t("settings.resetFailedTitle"),
        error instanceof Error ? error.message : String(error)
      )
    },
  })

  function confirmResetLocalData() {
    Alert.alert(
      t("settings.resetConfirmTitle"),
      t("settings.resetConfirmMessage"),
      [
        { text: t("common.cancel"), style: "cancel" },
        {
          text: t("common.delete"),
          style: "destructive",
          onPress: () => resetLocalDataMutation.mutate(),
        },
      ]
    )
  }

  return (
    <SafeAreaView className="flex-1 bg-background">
      <View className="h-14 flex-row items-center border-b border-border px-4">
        <Pressable
          accessibilityLabel={t("common.openNavigation")}
          accessibilityRole="button"
          className="mr-3 h-10 w-10 items-center justify-center rounded-md hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={openDrawer}
        >
          <Menu size={24} color="#a1a1aa" />
        </Pressable>
        <MText className="flex-1 text-lg font-semibold">{t("settings.title")}</MText>
      </View>
      <ScrollView contentContainerClassName="pb-6">
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t("settings.backendConnection")}
          className="mx-4 mt-4 min-h-14 flex-row items-center justify-between rounded-md border border-border p-4 hover:bg-accent focus:bg-accent active:bg-accent web:cursor-pointer"
          onPress={() => router.push("/backend-settings")}
        >
          <MText className="text-lg font-semibold">{t("settings.backendConnection")}</MText>
          <ChevronRight size={20} color="#a1a1aa" />
        </Pressable>
        <DarkModeSettings />
        <LanguageSettings />
        {systemReducesMotion && (
          <View className="mx-4 mt-3 min-h-14 flex-row items-center justify-between gap-4 rounded-md border border-border p-4">
            <View className="flex-1">
              <MText className="text-lg font-semibold">{t("settings.playAnimations")}</MText>
              <MText className="text-sm text-muted-foreground">
                {t("settings.playAnimationsHint")}
              </MText>
            </View>
            <Switch
              accessibilityLabel={t("settings.playAnimations")}
              onValueChange={setAlwaysAnimate}
              trackColor={{ false: "#8b8b9766", true: "#1f8549" }}
              value={alwaysAnimate}
            />
          </View>
        )}
        <View className="mt-4 items-center border-t border-border pt-4">
          {auth.isAuthenticated ? (
            <Button size="lg" variant="ghost" onPress={signOff}>
              <MText>{t("auth.signOff")}</MText>
            </Button>
          ) : (
            <Button
              size="lg"
              variant="ghost"
              onPress={() => router.push("/auth/login")}
            >
              <MText>{t("auth.signIn")}</MText>
            </Button>
          )}
        </View>
        <View className="mt-4 items-center border-t border-border pt-4">
          <Button
            isDisabled={resetLocalDataMutation.isPending}
            size="lg"
            variant="danger"
            onPress={confirmResetLocalData}
          >
            <MText>
              {resetLocalDataMutation.isPending
                ? t("common.deleting")
                : t("settings.deleteAllNotesAndCache")}
            </MText>
          </Button>
        </View>
      </ScrollView>
    </SafeAreaView>
  )
}
