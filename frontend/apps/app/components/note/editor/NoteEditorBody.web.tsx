import { useRef, useState } from "react"
import { View } from "react-native"
import { useColorScheme } from "@/hooks/useColorScheme"
import { isSelectionInBoldMarkdown, toggleBoldMarkdown } from "./boldMarkdown"
import { normalizeNoteBody } from "./markdownInputMode"
import { MarkdownToolbar } from "./MarkdownToolbar"

type Props = {
  defaultBody: string
  noteId: string
  onBodyChange: (body: string) => void
}
export function NoteEditorBody({ defaultBody, noteId, onBodyChange }: Props) {
  const [body, setBody] = useState(normalizeNoteBody(defaultBody))
  const [bold, setBold] = useState(false)
  const input = useRef<HTMLTextAreaElement>(null)
  const { isDarkColorScheme } = useColorScheme()
  // Only rehydrate when switching notes. Saving updates defaultBody for the
  // same note, and resetting then would drop text typed while saving.
  const [hydratedNoteId, setHydratedNoteId] = useState(noteId)
  if (hydratedNoteId !== noteId) {
    setHydratedNoteId(noteId)
    setBody(normalizeNoteBody(defaultBody))
    setBold(false)
  }
  function toggleBold() {
    const field = input.current
    if (!field) return
    const result = toggleBoldMarkdown(body, {
      start: field.selectionStart,
      end: field.selectionEnd,
    })
    setBody(result.body)
    onBodyChange(result.body)
    requestAnimationFrame(() => {
      field.focus()
      field.setSelectionRange(result.selection.start, result.selection.end)
      setBold(isSelectionInBoldMarkdown(result.body, result.selection))
    })
  }
  // TODO: make the editor uncontrolled here too, like on Android
  // (NoteEditorBody.tsx): seed it with the note's body, only listen to changes
  // in JavaScript, and apply edits such as bold through the editor itself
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
          setBold(
            isSelectionInBoldMarkdown(event.currentTarget.value, {
              start: event.currentTarget.selectionStart,
              end: event.currentTarget.selectionEnd,
            })
          )
        }
        onKeyDown={event => {
          if (
            (event.ctrlKey || event.metaKey) &&
            event.key.toLowerCase() === "b"
          ) {
            event.preventDefault()
            toggleBold()
          }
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
        boldActive={bold}
        bottomInset={0}
        onToggleBold={toggleBold}
      />
    </View>
  )
}
