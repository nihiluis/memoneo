import { useCallback, useMemo, useState } from "react"
import { useSafeAreaInsets } from "react-native-safe-area-context"
import { FlatList, Pressable, TextInput, View } from "react-native"
import { Stack, useLocalSearchParams, useRouter } from "expo-router"
import { useAtomValue } from "jotai"
import { useQuery } from "@tanstack/react-query"
import { authAtom, tokenAtom } from "@/lib/auth/state"
import { listTransferNotes } from "@/lib/notes/sync"
import { buildPathTree, flattenPathTree } from "@/lib/notes/pathTree"
import { toggleTransferSelection } from "@/lib/notes/transferSelection"
import {
  describeSyncResult,
  type TransferAction,
  type TransferNote,
} from "@/lib/notes/transfer"
import { useSyncDrawerMutation } from "@/components/navigation/actions/mutations"
import { MText } from "@/components/reusables/MText"
import {
  ArrowLeft,
  ArrowDownToLine,
  ArrowUpFromLine,
  RefreshCw,
  Search,
} from "lucide-react-native"
import { Button } from "@/components/reusables/Button"
import { TransferListState } from "@/components/transfers/TransferListState"
import { TransferNoteRow } from "@/components/transfers/TransferNoteRow"
import { TransferNotePreview } from "@/components/transfers/TransferNotePreview"
import { TransferFolderRow } from "@/components/transfers/TransferFolderRow"
import { useI18n } from "@/lib/i18n"

const actions: readonly TransferAction[] = ["upload", "download", "sync"]
const icons = {
  upload: ArrowUpFromLine,
  download: ArrowDownToLine,
  sync: RefreshCw,
}
const emptyNotes: TransferNote[] = []

export default function TransferScreen() {
  const { t } = useI18n()
  const labels: Record<TransferAction, string> = {
    upload: t("transfer.upload"),
    download: t("transfer.download"),
    sync: t("transfer.sync"),
  }
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams<{ action?: string }>()
  const initial = params.action
  const [action, setAction] = useState<TransferAction>(
    initial === "upload" || initial === "download" ? initial : "sync"
  )
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [search, setSearch] = useState("")
  const [expandedFolders, setExpandedFolders] = useState<Set<string>>(new Set())
  const [collapsedResults, setCollapsedResults] = useState<Set<string>>(new Set())
  const [message, setMessage] = useState("")
  const [previewId, setPreviewId] = useState<string>()
  const auth = useAtomValue(authAtom)
  const token = useAtomValue(tokenAtom)
  const router = useRouter()
  const { isSyncing, runSelected } = useSyncDrawerMutation()
  const query = useQuery({
    queryKey: ["transfer-notes", auth.user.id, action],
    enabled: auth.isAuthenticated && !!token,
    queryFn: () => listTransferNotes({ token, userId: auth.user.id }, action),
  })
  const signedIn = auth.isAuthenticated && !!token
  const notes = query.data ?? emptyNotes
  const previewNote = signedIn && previewId
    ? notes.find(note => note.id === previewId)
    : undefined
  const searchTerm = search.trim().toLowerCase()
  const searching = !!searchTerm
  const matchingNotes = useMemo(
    () =>
      searching
        ? notes.filter(note =>
            `${note.title} ${note.path}`.toLowerCase().includes(searchTerm)
          )
        : notes,
    [notes, searching, searchTerm]
  )
  const tree = useMemo(
    () => buildPathTree(matchingNotes, note => note.path, note => note.title),
    [matchingNotes]
  )
  const isFolderExpanded = useCallback(
    (folderId: string) =>
      searching ? !collapsedResults.has(folderId) : expandedFolders.has(folderId),
    [searching, collapsedResults, expandedFolders]
  )
  const rows = useMemo(
    () => flattenPathTree(tree, isFolderExpanded),
    [tree, isFolderExpanded]
  )
  const selectedIds = new Set(
    notes.filter(note => selected.has(note.id)).map(note => note.id)
  )
  const disabled =
    isSyncing ||
    query.isFetching ||
    !!query.error ||
    !auth.isAuthenticated ||
    !token

  async function run(all: boolean) {
    setMessage("")
    try {
      const result = await runSelected({
        action,
        selectedIds: all ? new Set(notes.map(note => note.id)) : selectedIds,
      })
      setMessage(describeSyncResult(result))
      setSelected(new Set())
    } catch {
      setMessage(t("transfer.actionStopped"))
    } finally {
      await query.refetch()
    }
  }

  const hasError = !!query.error
  const loading = query.isPending && auth.isAuthenticated && !!token

  function toggleSelection(ids: readonly string[]) {
    setSelected(current => toggleTransferSelection(current, ids))
  }

  function toggleFolder(folderId: string) {
    const updateFolders = searching ? setCollapsedResults : setExpandedFolders
    updateFolders(current => {
      const next = new Set(current)
      if (next.has(folderId)) next.delete(folderId)
      else next.add(folderId)
      return next
    })
  }

  return (
    <View
      className="flex-1 bg-background"
      style={{ paddingTop: insets.top, paddingBottom: insets.bottom }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      {previewNote && (
        <TransferNotePreview
          key={previewNote.id}
          note={previewNote}
          onClose={() => setPreviewId(undefined)}
        />
      )}
      <View className="w-full max-w-5xl flex-1 self-center px-3 py-3 sm:px-6 sm:py-4">
        <View className="mb-3 flex-row flex-wrap items-center justify-between gap-x-4 gap-y-2">
          <View className="flex-row items-center gap-2">
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("transfer.backToNotes")}
              onPress={() => {
                if (router.canGoBack()) router.back()
                else router.replace("/")
              }}
              className="h-10 w-10 items-center justify-center rounded-md hover:bg-muted"
            >
              <ArrowLeft size={20} color="#71717a" />
            </Pressable>
            <MText accessibilityRole="header" className="text-xl font-semibold">
              {t("transfer.title")}
            </MText>
          </View>
          <View
            accessibilityRole="tablist"
            className="flex-row gap-1 self-start rounded-lg bg-muted p-1"
          >
            {actions.map(kind => {
              const Icon = icons[kind]
              return (
                <Pressable
                  key={kind}
                  accessibilityRole="tab"
                  accessibilityState={{
                    selected: action === kind,
                    disabled: isSyncing,
                  }}
                  disabled={isSyncing}
                  className={`min-h-9 flex-row items-center justify-center gap-2 rounded-md px-3 ${
                    action === kind ? "bg-background" : "hover:opacity-70"
                  }`}
                  onPress={() => {
                    setAction(kind)
                    setSelected(new Set())
                    setPreviewId(undefined)
                    setMessage("")
                  }}
                >
                  <Icon size={15} color="#71717a" />
                  <MText
                    className={`text-sm ${
                      action === kind ? "font-semibold" : "text-muted-foreground"
                    }`}
                  >
                    {labels[kind]}
                  </MText>
                </Pressable>
              )
            })}
          </View>
        </View>
        <View className="flex-1 overflow-hidden rounded-xl border border-border bg-background">
          <View className="gap-1 border-b border-border p-2 sm:flex-row sm:items-center sm:gap-4 sm:px-3">
            <View className="min-h-10 flex-row items-center gap-2 rounded-md border border-border px-3 sm:flex-1">
              <Search size={16} color="#71717a" />
              <TextInput
                accessibilityLabel={t("transfer.searchNotes")}
                placeholder={t("transfer.searchPlaceholder")}
                placeholderTextColor="#71717a"
                value={search}
                onChangeText={value => {
                  setSearch(value)
                  setCollapsedResults(new Set())
                }}
                className="min-h-10 flex-1 text-sm text-foreground web:outline-none"
              />
            </View>
            <View className="flex-row flex-wrap items-center justify-between gap-x-3 px-1">
              {!hasError && !loading && (
                <MText className="text-xs text-muted-foreground">
                  {t("transfer.summary", { total: notes.length, selected: selectedIds.size })}
                </MText>
              )}
              <View className="flex-row gap-3">
                <Pressable
                  accessibilityRole="button"
                  disabled={disabled || !matchingNotes.length}
                  className="min-h-8 justify-center disabled:opacity-40"
                  onPress={() =>
                    setSelected(new Set(matchingNotes.map(note => note.id)))
                  }
                >
                  <MText className="text-xs font-medium">
                    {searching ? t("transfer.selectResults") : t("transfer.selectAll")}
                  </MText>
                </Pressable>
                {!!selectedIds.size && (
                  <Pressable
                    accessibilityRole="button"
                    disabled={isSyncing}
                    className="min-h-8 justify-center"
                    onPress={() => setSelected(new Set())}
                  >
                    <MText className="text-xs text-muted-foreground">
                      {t("common.clear")}
                    </MText>
                  </Pressable>
                )}
              </View>
            </View>
          </View>
          <FlatList
            style={{ flex: 1 }}
            contentContainerStyle={
              rows.length && !hasError ? undefined : { flexGrow: 1 }
            }
            data={hasError ? [] : rows}
            extraData={selected}
            keyExtractor={row => row.id}
            initialNumToRender={20}
            maxToRenderPerBatch={20}
            windowSize={7}
            ListEmptyComponent={
              <TransferListState
                loading={loading}
                error={hasError}
                signedIn={signedIn}
                searching={searching}
                retry={() => {
                  void query.refetch()
                }}
              />
            }
            renderItem={({ item }) => {
              if (item.kind === "folder") {
                return (
                  <TransferFolderRow
                    folder={item.folder}
                    depth={item.depth}
                    expanded={isFolderExpanded(item.folder.id)}
                    selected={selected}
                    disabled={disabled}
                    searching={searching}
                    onToggleFolder={() => toggleFolder(item.folder.id)}
                    onToggleSelection={toggleSelection}
                  />
                )
              }

              return (
                <TransferNoteRow
                  note={item.note}
                  depth={item.depth}
                  checked={selected.has(item.note.id)}
                  disabled={disabled}
                  onToggleSelection={() => toggleSelection([item.note.id])}
                  onPreview={() => setPreviewId(item.note.id)}
                />
              )
            }}
          />
          <View className="gap-2 border-t border-border p-2 sm:px-3">
            {!!message && (
              <MText
                accessibilityLiveRegion="polite"
                className="text-sm text-muted-foreground"
              >
                {message}
              </MText>
            )}
            <View className="flex-row flex-wrap items-center justify-end gap-x-4 gap-y-2">
              {(isSyncing || action === "sync") && (
                <MText
                  accessibilityLiveRegion="polite"
                  className="mr-auto text-xs text-muted-foreground"
                >
                  {isSyncing
                    ? t("transfer.inProgress", { action: labels[action] })
                    : t("transfer.conflictHint")}
                </MText>
              )}
              <View className="flex-row flex-wrap gap-2">
                <Button
                  variant="outline"
                  disabled={disabled || !notes.length}
                  onPress={() => {
                    void run(true)
                  }}
                >
                  <MText className="text-sm">
                    {notes.length
                      ? t("transfer.actionAllCount", { action: labels[action], count: notes.length })
                      : t("transfer.actionAll", { action: labels[action] })}
                  </MText>
                </Button>
                <Button
                  disabled={disabled || !selectedIds.size}
                  onPress={() => {
                    void run(false)
                  }}
                >
                  <MText className="text-sm">
                    {selectedIds.size
                      ? t("transfer.actionSelectedCount", { action: labels[action], count: selectedIds.size })
                      : t("transfer.actionSelected", { action: labels[action] })}
                  </MText>
                </Button>
              </View>
            </View>
          </View>
        </View>
      </View>
    </View>
  )
}
