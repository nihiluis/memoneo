import { useRef, useState } from "react"
import { View } from "react-native"
import { useColorScheme } from "@/hooks/useColorScheme"
import type { MarkdownFormat } from "@/modules/markdown-editor"
import {
  getMarkdownFormats,
  NO_MARKDOWN_FORMATS,
  toggleMarkdownFormat,
} from "./markdownFormatting"
import { normalizeNoteBody } from "./markdownInputMode"
import { MarkdownToolbar } from "./MarkdownToolbar"

// Pressed together with Ctrl or Cmd.
const SHORTCUTS: Record<string, MarkdownFormat> = {
  b: "bold",
  i: "italic",
  "shift+x": "strikethrough",
}

type Props = {
  defaultBody: string
  noteId: string
  onBodyChange: (body: string) => void
}
export function NoteEditorBody({ defaultBody, noteId, onBodyChange }: Props) {
  const [body, setBody] = useState(normalizeNoteBody(defaultBody))
  const [formats, setFormats] = useState(NO_MARKDOWN_FORMATS)
  const input = useRef<HTMLTextAreaElement>(null)
  const { isDarkColorScheme } = useColorScheme()
  // Only rehydrate when switching notes. Saving updates defaultBody for the
  // same note, and resetting then would drop text typed while saving.
  const [hydratedNoteId, setHydratedNoteId] = useState(noteId)
  if (hydratedNoteId !== noteId) {
    setHydratedNoteId(noteId)
    setBody(normalizeNoteBody(defaultBody))
    setFormats(NO_MARKDOWN_FORMATS)
  }
  function toggleFormat(format: MarkdownFormat) {
    const field = input.current
    if (!field) return
    const result = toggleMarkdownFormat(
      body,
      { start: field.selectionStart, end: field.selectionEnd },
      format
    )
    setBody(result.body)
    onBodyChange(result.body)
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(result.selection.start, result.selection.end)
      setFormats(getMarkdownFormats(result.body, result.selection))
    })
  }
  // TODO: make the editor uncontrolled here too, like on Android
  // (NoteEditorBody.tsx): seed it with the note's body, only listen to changes
  // in JavaScript, and apply edits such as formatting through the editor itself
  // instead of re-rendering the whole body on every keystroke.
  return (
    <View className="flex-1">
      <textarea
        ref={input}
        aria-label="Note body"
        value={body}
        placeholder="Start writing…"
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
          padding: "24px 24px 100px",
        }}
      />
      <MarkdownToolbar
        formats={formats}
        bottomInset={0}
        onToggleFormat={toggleFormat}
      />
    </View>
  )
}
