import { useState } from "react"
import { Platform, View } from "react-native"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtomValue } from "jotai"
import { Button } from "@/components/reusables/Button"
import { Input } from "@/components/reusables/Input"
import { MText } from "@/components/reusables/MText"
import { resetNoteCache } from "@/lib/notes/cache"
import { clearStoredToken, authAtom } from "@/lib/auth/state"
import {
  getBackendUrls,
  normalizeBackendUrl,
  saveBackendUrls,
} from "@/lib/settings/urls"
import { checkBackendConnection } from "@/lib/settings/connection"
import { useI18n } from "@/lib/i18n"

export function BackendSettings() {
  const { t } = useI18n()
  const auth = useAtomValue(authAtom)
  const queryClient = useQueryClient()
  const [urls, setUrls] = useState(getBackendUrls)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState("")
  const connection = useMutation({
    mutationFn: () => checkBackendConnection(urls),
    onSuccess: () => setMessage(t("backend.connected")),
    onError: error => setMessage(t("backend.connectionFailed", { message: error.message })),
  })

  async function save() {
    setSaving(true)
    try {
      const normalized = {
        apiUrl: normalizeBackendUrl(urls.apiUrl),
        authUrl: normalizeBackendUrl(urls.authUrl),
      }
      await clearStoredToken()
      await resetNoteCache()
      await saveBackendUrls(normalized)
      if (Platform.OS === "web") {
        // Reload so no session or sync cache from the previous backend is reused.
        window.location.reload()
        return
      }
      queryClient.clear()
      setUrls(normalized)
      setMessage(t("backend.savedSignIn"))
    } catch (error) {
      setMessage(error instanceof Error ? error.message : String(error))
    } finally {
      setSaving(false)
    }
  }

  return (
    <View className="mx-4 mt-4 gap-3 rounded-md border border-border p-4">
      <MText className="text-lg font-semibold">{t("backend.title")}</MText>
      <MText className="text-sm text-muted-foreground">
        {t("backend.description")}
        {auth.isAuthenticated ? ` ${t("backend.signOutBeforeChanging")}` : ""}
      </MText>
      <MText>{t("backend.notesApiUrl")}</MText>
      <Input
        accessibilityLabel={t("backend.notesApiUrl")}
        value={urls.apiUrl}
        editable={!auth.isAuthenticated && !connection.isPending && !saving}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={apiUrl => {
          setUrls(current => ({ ...current, apiUrl }))
          setMessage("")
        }}
        placeholder="https://api.example.com"
      />
      <MText>{t("backend.authUrl")}</MText>
      <Input
        accessibilityLabel={t("backend.authUrl")}
        value={urls.authUrl}
        editable={!auth.isAuthenticated && !connection.isPending && !saving}
        autoCapitalize="none"
        autoCorrect={false}
        onChangeText={authUrl => {
          setUrls(current => ({ ...current, authUrl }))
          setMessage("")
        }}
        placeholder="https://auth.example.com"
      />
      <Button
        variant="outline"
        isDisabled={connection.isPending || saving}
        onPress={() => {
          setMessage("")
          connection.mutate()
        }}
      >
        <MText>{connection.isPending ? t("backend.checking") : t("backend.checkConnection")}</MText>
      </Button>
      <Button
        isDisabled={auth.isAuthenticated || connection.isPending || saving}
        onPress={() => { void save() }}
      >
        <MText>{saving ? t("common.saving") : t("backend.saveUrls")}</MText>
      </Button>
      {!!message && <MText accessibilityRole="alert">{message}</MText>}
    </View>
  )
}
