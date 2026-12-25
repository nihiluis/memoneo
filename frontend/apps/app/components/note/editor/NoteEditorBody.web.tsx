import { useRef, useState } from "react"
import { View } from "react-native"
import { useColorScheme } from "@/hooks/useColorScheme"
import type { MarkdownFormat } from "@/modules/markdown-editor"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import type { PaletteName } from "@/lib/theme/palette"
import { usePalette } from "@/lib/theme/usePalette"
import { EDITOR_GUTTER } from "./editorGutter"
import { LinePlanner } from "./LinePlanner.web"
import { insertDictation, type MarkdownEditResult } from "./markdownEdit"
import {
  getMarkdownFormats,
  NO_MARKDOWN_FORMATS,
  toggleMarkdownFormat,
} from "./markdownFormatting"
import { normalizeNoteBody } from "./markdownInputMode"
import { MarkdownToolbar } from "./MarkdownToolbar"
import { useDictation } from "./useDictation"

// Pressed together with Ctrl or Cmd.
const SHORTCUTS: Record<string, MarkdownFormat> = {
  b: "bold",
  i: "italic",
  "shift+x": "strikethrough",
}

type Props = {
  color?: PaletteName
  defaultBody: string
  noteId: string
  onBodyChange: (body: string) => void
}
export function NoteEditorBody({ color = "blue", defaultBody, noteId, onBodyChange }: Props) {
  const { t } = useI18n()
  const [body, setBody] = useState(normalizeNoteBody(defaultBody))
  const [formats, setFormats] = useState(NO_MARKDOWN_FORMATS)
  const input = useRef<HTMLTextAreaElement>(null)
  const { isDarkColorScheme } = useColorScheme()
  const { solid } = usePalette()[color]
  const dictation = useDictation()
  // Only rehydrate when switching notes. Saving updates defaultBody for the
  // same note, and resetting then would drop text typed while saving.
  const [hydratedNoteId, setHydratedNoteId] = useState(noteId)
  if (hydratedNoteId !== noteId) {
    setHydratedNoteId(noteId)
    setBody(normalizeNoteBody(defaultBody))
    setFormats(NO_MARKDOWN_FORMATS)
  }
  function applyEdit(field: HTMLTextAreaElement, result: MarkdownEditResult) {
    setBody(result.body)
    onBodyChange(result.body)
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(result.selection.start, result.selection.end)
      setFormats(getMarkdownFormats(result.body, result.selection))
    })
  }
  function toggleFormat(format: MarkdownFormat) {
    const field = input.current
    if (!field) return
    applyEdit(
      field,
      toggleMarkdownFormat(
        body,
        { start: field.selectionStart, end: field.selectionEnd },
        format
      )
    )
  }
  async function dictate() {
    if (dictation.status === "idle") {
      await dictation.start()
      return
    }
    const dictatedNoteId = noteId
    const text = await dictation.stop()
    const field = input.current
    if (!text || !field) return
    // Read the textarea, not `body`: this closure is from before transcribing.
    if (field.dataset.noteId !== dictatedNoteId) {
      Alert.alert(
        t("editor.dictationDiscardedTitle"),
        t("editor.dictationDiscardedMessage")
      )
      return
    }
    applyEdit(
      field,
      insertDictation(
        field.value,
        { start: field.selectionStart, end: field.selectionEnd },
        text
      )
    )
  }
  // TODO: make the editor uncontrolled here too, like on Android
  // (NoteEditorBody.tsx): seed it with the note's body, only listen to changes
  // in JavaScript, and apply edits such as formatting through the editor itself
  // instead of re-rendering the whole body on every keystroke.
  return (
    <View className="flex-1">
      <textarea
        ref={input}
        aria-label={t("editor.noteBody")}
        data-note-id={noteId}
        value={body}
        placeholder={t("editor.startWriting")}
        onChange={event => {
          const text = normalizeNoteBody(event.target.value)
          setBody(text)
          onBodyChange(text)
        }}
        onSelect={event =>
          setFormats(
            getMarkdownFormats(event.currentTarget.value, {
              start: event.currentTarget.selectionStart,
              end: event.currentTarget.selectionEnd,
            })
          )
        }
        onKeyDown={event => {
          if (!(event.ctrlKey || event.metaKey) || event.altKey) return
          const format = SHORTCUTS[`${event.shiftKey ? "shift+" : ""}${event.key.toLowerCase()}`]
          if (!format) return
          event.preventDefault()
          toggleFormat(format)
        }}
        style={{
          flex: 1,
          width: "100%",
          resize: "none",
          border: 0,
          outline: "none",
          boxSizing: "border-box",
          background: "transparent",
          color: isDarkColorScheme ? "#fafafa" : "#18181b",
          fontFamily: "inherit",
          fontSize: 18,
          lineHeight: 1.6,
          caretColor: solid,
          padding: `12px ${EDITOR_GUTTER} 120px`,
        }}
      />
      <LinePlanner body={body} color={color} input={input}>
        <MarkdownToolbar
          color={color}
          formats={formats}
          bottomInset={0}
          onToggleFormat={toggleFormat}
          canDictate={dictation.available}
          dictationStatus={dictation.status}
          onDictate={dictate}
          onCancelDictation={dictation.cancel}
        />
      </LinePlanner>
    </View>
  )
}
