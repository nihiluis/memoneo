import { Alert } from "@/lib/alert"
import {
  BottomSheetBackdrop,
  BottomSheetModal,
  BottomSheetView,
  type BottomSheetBackdropProps,
} from "@gorhom/bottom-sheet"
import type { Note } from "@memoneo/shared"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useAtom, useAtomValue } from "jotai"
import type React from "react"
import { useCallback, useRef, useState } from "react"
import {
  Dimensions,
  Platform,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native"
import { Drawer } from "react-native-drawer-layout"
import { DragLayer } from "@/components/drag/DragLayer"
import { THEME_COLORS } from "@/constants/theme"
import { useColorScheme } from "@/hooks/useColorScheme"

import { authAtom, tokenAtom } from "@/lib/auth/state"
import { t } from "@/lib/i18n"
import { loadNoteCache } from "@/lib/notes/cache"
import { deleteLocalNote } from "@/lib/notes/local"
import {
  NOTES_CACHE_QUERY_KEY,
  NOTES_FOLDERS_QUERY_KEY,
  NOTES_LOCAL_QUERY_KEY,
} from "@/lib/notes/query"
import { selectedNoteIdAtom, useNotesState } from "@/lib/notes/state"
import {
  syncLocalNote,
  uploadLocalNote,
  type SingleNoteOverwriteWarning,
  type SingleNoteSyncAction,
} from "@/lib/notes/sync"

import { AppDrawerContext } from "./appDrawerContext"
import { DrawerContent } from "./DrawerContent"
import { WebNoteOptionsDialog } from "./WebNoteOptionsDialog"
import { getNoteFileName, NoteOptionsSheet } from "./NoteOptionsSheet"

export { useAppDrawer } from "./appDrawerContext"

const WINDOW_WIDTH = Dimensions.get("window").width
const DRAWER_WIDTH = Math.min(340, WINDOW_WIDTH * 0.86)

export function AppDrawer({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions()
  const { isDarkColorScheme } = useColorScheme()
  const wideWeb = Platform.OS === "web" && width >= 900
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const permanent = wideWeb && !sidebarCollapsed
  const queryClient = useQueryClient()
  const auth = useAtomValue(authAtom)
  const token = useAtomValue(tokenAtom)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const [optionsNote, setOptionsNote] = useState<Note | null>(null)
  const [selectedNoteId, setSelectedNoteId] = useAtom(selectedNoteIdAtom)
  const noteOptionsSheetRef = useRef<BottomSheetModal>(null)

  const notesState = useNotesState()
  const noteCacheQuery = useQuery({
    queryKey: NOTES_CACHE_QUERY_KEY,
    queryFn: loadNoteCache,
  })

  const notes = notesState.notes

  const closeDrawer = useCallback(() => {
    setDrawerOpen(false)
  }, [])

  const openDrawer = useCallback(() => {
    if (wideWeb) {
      setSidebarCollapsed(collapsed => !collapsed)
      setDrawerOpen(false)
    } else {
      setDrawerOpen(true)
    }
  }, [wideWeb])

  const openNoteOptions = useCallback((note: Note) => {
    setOptionsNote(note)
    noteOptionsSheetRef.current?.present()
  }, [])

  const closeNoteOptions = useCallback(() => {
    setOptionsNote(null)
    noteOptionsSheetRef.current?.dismiss()
  }, [])

  const deleteNoteMutation = useMutation({
    mutationFn: deleteLocalNote,
    onSuccess: async (_result, deletedNote) => {
      closeNoteOptions()
      notesState.removeNote(deletedNote.id)
      await queryClient.invalidateQueries({ queryKey: NOTES_LOCAL_QUERY_KEY })

      if (selectedNoteId !== deletedNote.id) {
        return
      }

      const nextNoteId =
        notes.find(note => note.id !== deletedNote.id)?.id ?? ""
      setSelectedNoteId(nextNoteId)
    },
    onError: error => {
      Alert.alert(
        t("drawer.deleteFailed"),
        error instanceof Error ? error.message : String(error)
      )
    },
  })

  const singleNoteSyncMutation = useMutation({
    mutationFn: async ({
      action,
      note,
    }: {
      action: SingleNoteSyncAction
      note: Note
    }) => {
      if (!auth.isAuthenticated || !token) {
        throw new Error(t("sync.signInBeforeSync"))
      }

      const syncAuth = { token, userId: auth.user.id }
      const options = { confirmOverwrite: confirmSingleNoteOverwrite }

      if (action === "upload") {
        return uploadLocalNote(syncAuth, note, options)
      }

      return syncLocalNote(syncAuth, note, action, options)
    },
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: NOTES_LOCAL_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: NOTES_FOLDERS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: NOTES_CACHE_QUERY_KEY }),
      ])
      await Promise.all([
        queryClient.refetchQueries({
          queryKey: NOTES_LOCAL_QUERY_KEY,
          type: "active",
        }),
        queryClient.refetchQueries({
          queryKey: NOTES_FOLDERS_QUERY_KEY,
          type: "active",
        }),
        queryClient.refetchQueries({
          queryKey: NOTES_CACHE_QUERY_KEY,
          type: "active",
        }),
      ])
      closeNoteOptions()
    },
    onError: error => {
      Alert.alert(
        t("sync.syncFailed"),
        error instanceof Error ? error.message : String(error)
      )
    },
  })

  const confirmDeleteNote = useCallback(
    (note: Note) => {
      Alert.alert(
        t("drawer.deleteNoteTitle"),
        t("drawer.deleteNoteMessage", { fileName: getNoteFileName(note) }),
        [
          { text: t("common.cancel"), style: "cancel" },
          {
            text: t("common.delete"),
            style: "destructive",
            onPress: () => deleteNoteMutation.mutate(note),
          },
        ]
      )
    },
    [deleteNoteMutation]
  )

  const syncSingleNote = useCallback(
    (note: Note, action: SingleNoteSyncAction) => {
      if (singleNoteSyncMutation.isPending) {
        return
      }

      singleNoteSyncMutation.mutate({ note, action })
    },
    [singleNoteSyncMutation]
  )

  const renderBackdrop = useCallback(
    (props: BottomSheetBackdropProps) => (
      <BottomSheetBackdrop
        {...props}
        appearsOnIndex={0}
        disappearsOnIndex={-1}
        opacity={0.45}
      />
    ),
    []
  )

  const lastSync = optionsNote?.id
    ? noteCacheQuery.data?.[optionsNote.id]?.lastSync
    : undefined

  return (
    <AppDrawerContext.Provider
      value={{ closeDrawer, drawerOpen: permanent || drawerOpen, openDrawer, permanent }}
    >
      <DragLayer>
        <Drawer
          configureGestureHandler={gesture =>
            gesture.activeOffsetX([-10, 10]).failOffsetY([-12, 12])
          }
          drawerPosition="left"
          drawerStyle={[
            styles.drawer,
            {
              width: Math.min(340, width * 0.86),
              backgroundColor: THEME_COLORS[isDarkColorScheme ? "dark" : "light"].sidebar,
              borderRightWidth: 0,
            },
          ]}
          drawerType={permanent ? "permanent" : "front"}
          onClose={closeDrawer}
          onOpen={() => setDrawerOpen(true)}
          open={drawerOpen}
          overlayStyle={styles.drawerOverlay}
          renderDrawerContent={() => (
            <DrawerContent onOpenNoteOptions={openNoteOptions} />
          )}
          swipeEdgeWidth={WINDOW_WIDTH}
          swipeEnabled={Platform.OS !== "web"}
        >
          <View className={wideWeb ? "flex-1 bg-sidebar p-2.5" : "flex-1"}>
            <View className={wideWeb ? "flex-1 overflow-hidden rounded-[20px]" : "flex-1"}>
              {children}
            </View>
          </View>
        </Drawer>

        {Platform.OS === "web" ? (
          <WebNoteOptionsDialog
            note={optionsNote}
            onClose={closeNoteOptions}
            isAuthenticated={auth.isAuthenticated}
            isDeleting={deleteNoteMutation.isPending}
            isSyncing={singleNoteSyncMutation.isPending}
            lastSync={lastSync}
            onDelete={confirmDeleteNote}
            onSync={syncSingleNote}
          />
        ) : (
          <BottomSheetModal
            backdropComponent={renderBackdrop}
            backgroundStyle={styles.sheetBackground}
            handleIndicatorStyle={styles.sheetHandle}
            ref={noteOptionsSheetRef}
            snapPoints={["64%"]}
          >
            <BottomSheetView style={styles.flex}>
              {optionsNote && (
                <NoteOptionsSheet
                  isAuthenticated={auth.isAuthenticated}
                  isDeleting={deleteNoteMutation.isPending}
                  isSyncing={singleNoteSyncMutation.isPending}
                  lastSync={lastSync}
                  note={optionsNote}
                  onDelete={confirmDeleteNote}
                  onSync={syncSingleNote}
                />
              )}
            </BottomSheetView>
          </BottomSheetModal>
        )}
      </DragLayer>
    </AppDrawerContext.Provider>
  )
}

function confirmSingleNoteOverwrite(warning: SingleNoteOverwriteWarning) {
  return new Promise<boolean>(resolve => {
    Alert.alert(warning.title, warning.message, [
      {
        text: t("common.cancel"),
        style: "cancel",
        onPress: () => resolve(false),
      },
      {
        text: warning.confirmText,
        style: "destructive",
        onPress: () => resolve(true),
      },
    ])
  })
}

const styles = StyleSheet.create({
  drawer: {
    backgroundColor: "hsl(240 10% 3.9%)",
    width: DRAWER_WIDTH,
  },
  drawerOverlay: {
    backgroundColor: "rgba(0, 0, 0, 0.4)",
  },
  sheetBackground: {
    backgroundColor: "hsl(240 3.7% 15.9%)",
  },
  flex: {
    flex: 1,
  },
  sheetHandle: {
    backgroundColor: "#71717a",
  },
})
