import type { Note } from "@memoneo/shared"
import { useQueryClient } from "@tanstack/react-query"
import { useStore } from "jotai"
import { useCallback } from "react"

import { BIN_TARGET, folderTarget } from "@/components/drag/dragState"
import { toastAtom } from "@/components/ui/Toast"
import { Alert } from "@/lib/alert"
import { t } from "@/lib/i18n"
import { deleteLocalNote, moveLocalNote, restoreLocalNote } from "@/lib/notes/local"
import { openDraftAtom } from "@/lib/notes/openDraft"
import { NOTES_FOLDERS_QUERY_KEY, NOTES_LOCAL_QUERY_KEY, sortNotes } from "@/lib/notes/query"
import {
  drawerExpandedFolderIdsAtom,
  getNoteParentFolderId,
  notesAtom,
  selectedNoteIdAtom,
} from "@/lib/notes/state"

import { getNoteTitle } from "./noteTree"

const FOLDER_PREFIX = folderTarget("")

/** Moves a dropped note into a folder or deletes it, both with a way back. */
export function useNoteDrop() {
  const store = useStore()
  const queryClient = useQueryClient()

  return useCallback(
    async (targetId: string, dropped: Note) => {
      /** Swaps a note in the list, together with the selection that points to it. */
      function replace(oldId: string, next: Note | null) {
        const update = (notes: Note[] = []) => {
          const others = notes.filter(note => note.id !== oldId && note.id !== next?.id)
          return next ? sortNotes([next, ...others]) : others
        }
        queryClient.setQueryData<Note[]>(NOTES_LOCAL_QUERY_KEY, update)
        store.set(notesAtom, update)
      }

      async function move(note: Note, path: string) {
        const wasSelected = store.get(selectedNoteIdAtom) === note.id
        const moved = await moveLocalNote(note, path)
        replace(note.id, moved)
        if (wasSelected) store.set(selectedNoteIdAtom, moved.id)
        if (path) store.set(drawerExpandedFolderIdsAtom, ids => new Set([...ids, path]))
        await queryClient.invalidateQueries({ queryKey: NOTES_FOLDERS_QUERY_KEY })
        return moved
      }

      const attempt = async (title: string, action: () => Promise<void>) => {
        try {
          await action()
        } catch (error) {
          Alert.alert(title, error instanceof Error ? error.message : String(error))
        }
      }

      try {
        await store.get(openDraftAtom)?.save()
      } catch {
        // The editor reports why saving failed. Its text only exists there, so leave the note alone.
        return
      }
      // Saving updates the query cache first. The atom follows with the next render,
      // so it can still have the old text here.
      const stored = queryClient.getQueryData<Note[]>(NOTES_LOCAL_QUERY_KEY)
      const note = (stored ?? store.get(notesAtom)).find(({ id }) => id === dropped.id) ?? dropped
      const title = getNoteTitle(note) || t("common.untitled")

      if (targetId === BIN_TARGET) {
        await attempt(t("drawer.deleteFailed"), async () => {
          const wasSelected = store.get(selectedNoteIdAtom) === note.id
          await deleteLocalNote(note)
          replace(note.id, null)
          if (wasSelected) store.set(selectedNoteIdAtom, store.get(notesAtom)[0]?.id ?? "")
          store.set(toastAtom, {
            message: t("drawer.deletedToast", { title }),
            undo: () =>
              attempt(t("drawer.undoFailed"), async () => {
                const restored = await restoreLocalNote(note)
                replace(note.id, restored)
                if (wasSelected) store.set(selectedNoteIdAtom, restored.id)
              }),
          })
        })
        return
      }

      if (!targetId.startsWith(FOLDER_PREFIX)) return
      const path = targetId.slice(FOLDER_PREFIX.length)
      const oldPath = getNoteParentFolderId(note)
      if (path === oldPath) return
      await attempt(t("drawer.moveFailed"), async () => {
        const moved = await move(note, path)
        store.set(toastAtom, {
          message: path
            ? t("drawer.movedToFolderToast", { folder: path.split("/").at(-1) ?? path })
            : t("drawer.movedOutOfFolderToast"),
          undo: () => attempt(t("drawer.undoFailed"), async () => void (await move(moved, oldPath))),
        })
      })
    },
    [queryClient, store]
  )
}
