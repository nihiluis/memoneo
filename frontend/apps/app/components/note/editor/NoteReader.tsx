import { Alert } from "@/lib/alert"
import type { Note } from "@memoneo/shared"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useAtomValue, useSetAtom } from "jotai"
import { useCallback, useEffect, useRef, useState } from "react"
import { ActivityIndicator, View } from "react-native"

import { MText } from "@/components/reusables/MText"
import { useI18n } from "@/lib/i18n"
import { createLocalNote, writeLocalNote } from "@/lib/notes/local"
import { openDraftAtom } from "@/lib/notes/openDraft"
import { upsertNoteInLocalQueryCache } from "@/lib/notes/query"
import {
  getNoteParentFolderId,
  selectedNoteAtom,
  selectedNoteIdAtom,
  useNotesState,
} from "@/lib/notes/state"
import { getFolderColor } from "@/lib/theme/palette"

import { NoteEditorBody } from "./NoteEditorBody"
import { NoteHeader } from "./NoteHeader"
import { classifyIncomingNote, type NoteContent } from "./incomingNote"
import { isDraftDirty, type DraftSnapshot } from "./draftSnapshot"
import { normalizeNoteBody } from "./markdownInputMode"

type SaveVariables = {
  note: Note
  draft: DraftSnapshot
}

export function NoteReader() {
  const { t } = useI18n()
  const { error, isLoading } = useNotesState()
  const note = useAtomValue(selectedNoteAtom)

  const [title, setTitle] = useState("")
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false)
  const noteRef = useRef<Note | null>(null)
  const titleRef = useRef("")
  const bodyRef = useRef("")
  const savedDraftRef = useRef<DraftSnapshot | null>(null)
  const hydratedNoteIdRef = useRef<string | null>(null)
  // The stored content that the current draft is based on.
  const baseContentRef = useRef<NoteContent | null>(null)
  // Remounts the body editor, which otherwise keeps its text for the same note.
  const [reloadCount, setReloadCount] = useState(0)
  const queryClient = useQueryClient()
  const setSelectedNoteId = useSetAtom(selectedNoteIdAtom)

  const updateUnsavedChanges = useCallback(() => {
    const currentNote = noteRef.current
    const savedDraft = savedDraftRef.current
    const currentDraft = currentNote
      ? {
          noteId: currentNote.id,
          title: titleRef.current,
          body: bodyRef.current,
        }
      : null
    const nextHasUnsavedChanges = isDraftDirty(savedDraft, currentDraft)
    setHasUnsavedChanges(current =>
      current === nextHasUnsavedChanges ? current : nextHasUnsavedChanges,
    )
  }, [])

  const saveNoteMutation = useMutation({
    mutationFn: async ({ note: currentNote, draft }: SaveVariables) => {
      const nextTitle = draft.title.trim()

      if (currentNote.id === "unsaved") {
        const createdNote = await createLocalNote(
          nextTitle || t("common.untitled"),
          draft.body
        )
        return { kind: "created" as const, note: createdNote, draft }
      }

      const resolvedTitle = nextTitle || currentNote.title || t("common.untitled")
      const updatedNote: Note = {
        ...currentNote,
        title: resolvedTitle,
        body: draft.body,
        decryptedBody: draft.body,
        updated_at: new Date().toISOString(),
      }
      await writeLocalNote(updatedNote, draft.body)
      return { kind: "updated" as const, note: updatedNote, draft }
    },
    onSuccess: result => {
      upsertNoteInLocalQueryCache(queryClient, result.note)

      if (result.kind === "created") {
        const n = noteRef.current
        const currentDraft: DraftSnapshot | null = n
          ? { noteId: n.id, title: titleRef.current, body: bodyRef.current }
          : null
        // Only sync local title/body if the user hasn't edited since this save.
        if (
          currentDraft &&
          !isDraftDirty(result.draft, currentDraft) &&
          n?.id === "unsaved"
        ) {
          bodyRef.current = result.note.body
          titleRef.current = result.note.title
          setTitle(result.note.title)
        }
        setSelectedNoteId(result.note.id)
        return
      }

      savedDraftRef.current = result.draft
      if (noteRef.current?.id === result.note.id) {
        baseContentRef.current = result.note
      }
      updateUnsavedChanges()
    },
    onError: error => {
      Alert.alert(
        t("editor.saveFailed"),
        error instanceof Error ? error.message : String(error)
      )
    },
  })

  const { isPending: isSaving, mutateAsync: saveNote } = saveNoteMutation

  const setOpenDraft = useSetAtom(openDraftAtom)
  useEffect(() => {
    setOpenDraft({
      save: async () => {
        const currentNote = noteRef.current
        if (!currentNote) return
        const draft = { noteId: currentNote.id, title: titleRef.current, body: bodyRef.current }
        if (isDraftDirty(savedDraftRef.current, draft)) await saveNote({ note: currentNote, draft })
      },
    })
    return () => setOpenDraft(null)
  }, [saveNote, setOpenDraft])

  const handleSave = useCallback(() => {
    const currentNote = noteRef.current
    if (!currentNote || saveNoteMutation.isPending) {
      return
    }
    const draft: DraftSnapshot = {
      noteId: currentNote.id,
      title: titleRef.current,
      body: bodyRef.current,
    }
    saveNoteMutation.mutate({ note: currentNote, draft })
  }, [saveNoteMutation])

  const handleChangeTitle = useCallback((nextTitle: string) => {
    setTitle(nextTitle)
    titleRef.current = nextTitle
    updateUnsavedChanges()
  }, [updateUnsavedChanges])

  const handleBodyChange = useCallback((nextBody: string) => {
    bodyRef.current = normalizeNoteBody(nextBody)
    updateUnsavedChanges()
  }, [updateUnsavedChanges])

  // When the selected note (or its id) changes: sync refs, reset draft/saved snapshots,
  // and hydrate title/body/style from the server note. Same id + new object only updates noteRef,
  // unless a sync replaced the content.
  useEffect(() => {
    const noteId = note?.id ?? null
    if (hydratedNoteIdRef.current === noteId) {
      const currentNote = noteRef.current
      if (!note || !currentNote) {
        noteRef.current = note
        return
      }

      const change = classifyIncomingNote(
        baseContentRef.current,
        note,
        isDraftDirty(savedDraftRef.current, {
          noteId: note.id,
          title: titleRef.current,
          body: bodyRef.current,
        })
      )
      if (change === "adopt") {
        noteRef.current = note
        return
      }
      if (change === "keepDraft") {
        noteRef.current = { ...note, version: currentNote.version }
        return
      }
      setReloadCount(count => count + 1)
    }

    hydratedNoteIdRef.current = noteId
    noteRef.current = note
    baseContentRef.current = note

    const nextTitle = note?.title ?? ""
    const nextBody = normalizeNoteBody(note?.body ?? "")

    titleRef.current = nextTitle
    bodyRef.current = nextBody
    savedDraftRef.current = note
      ? { noteId: note.id, title: nextTitle, body: nextBody }
      : null
    setHasUnsavedChanges(false)
    setTitle(nextTitle)
  }, [note])

  const folder = note ? getNoteParentFolderId(note) : ""
  const color = getFolderColor(folder)

  return (
    <View className="flex-1">
      <NoteHeader
        color={color}
        folder={folder}
        note={note}
        hasUnsavedChanges={hasUnsavedChanges}
        saveDisabled={!note || isSaving}
        title={title}
        onChangeTitle={handleChangeTitle}
        onSave={handleSave}
      />

      {isLoading && (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator />
        </View>
      )}

      {!isLoading && error && (
        <View className="flex-1 justify-center px-6">
          <MText className="text-center text-destructive">
            {t("editor.failedToLoadNotes")}
          </MText>
        </View>
      )}

      {!isLoading && !error && !note && (
        <View className="flex-1 items-center justify-center px-6">
          <MText className="text-center text-muted-foreground">
            {t("editor.noNoteSelected")}
          </MText>
        </View>
      )}

      {!isLoading && !error && note && (
        <NoteEditorBody
          key={reloadCount}
          color={color}
          defaultBody={normalizeNoteBody(note.body)}
          noteId={note.id}
          onBodyChange={handleBodyChange}
        />
      )}
    </View>
  )
}
