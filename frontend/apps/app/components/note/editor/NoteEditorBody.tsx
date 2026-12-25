import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react"
import {
  Platform,
  StyleSheet,
  TextInput,
  type LayoutChangeEvent,
  type TextInputSelectionChangeEvent,
  View,
} from "react-native"
import { KeyboardAvoidingView } from "react-native-keyboard-controller"
import { useSafeAreaInsets } from "react-native-safe-area-context"

import { useColorScheme } from "@/hooks/useColorScheme"
import { useThemeColor } from "@/hooks/useThemeColor"
import { Alert } from "@/lib/alert"
import { useI18n } from "@/lib/i18n"
import type { PaletteName } from "@/lib/theme/palette"
import {
  MarkdownDecorator,
  type MarkdownDecoratorRef,
  type MarkdownFormat,
  type MarkdownFormats,
  type MarkdownStyle,
} from "@/modules/markdown-editor"

import {
  insertDictation,
  type MarkdownEditResult,
  type TextSelection,
} from "./markdownEdit"
import {
  areMarkdownFormatsEqual,
  getMarkdownFormats,
  NO_MARKDOWN_FORMATS,
  toggleMarkdownFormat,
} from "./markdownFormatting"
import { normalizeNoteBody } from "./markdownInputMode"
import { MarkdownToolbar } from "./MarkdownToolbar"
import { getEditorBottomPadding } from "./editorInsets"
import { useDictation } from "./useDictation"

const HEADING_FONT_SIZES = [26, 22, 19, 17, 16, 16]

const MARKDOWN_STYLES: Record<"light" | "dark", MarkdownStyle> = {
  light: {
    headingFontSizes: HEADING_FONT_SIZES,
    syntaxColor: "#a1a1aa",
    linkColor: "#2563eb",
    codeBackgroundColor: "#f4f4f5",
    blockquoteColor: "#52525b",
  },
  dark: {
    headingFontSizes: HEADING_FONT_SIZES,
    syntaxColor: "#71717a",
    linkColor: "#60a5fa",
    codeBackgroundColor: "#27272a",
    blockquoteColor: "#a1a1aa",
  },
}

// The Android decorator hides markdown markers and owns the editing rules
// around them. Elsewhere the markdown is edited as plain text.
function hasNativeFormatting() {
  return Platform.OS === "android"
}

type NoteEditorBodyProps = {
  color?: PaletteName
  defaultBody: string
  noteId: string
  onBodyChange: (body: string) => void
}

function areNoteEditorBodyPropsEqual(
  prev: NoteEditorBodyProps,
  next: NoteEditorBodyProps,
): boolean {
  const defaultBodyEq = prev.defaultBody === next.defaultBody
  const noteIdEq = prev.noteId === next.noteId
  const onBodyChangeEq = prev.onBodyChange === next.onBodyChange
  if (defaultBodyEq && noteIdEq && onBodyChangeEq && prev.color === next.color) {
    return true
  }
  return false
}

function NoteEditorBodyComponent({
  color = "blue",
  defaultBody,
  noteId,
  onBodyChange,
}: NoteEditorBodyProps) {
  const { t } = useI18n()
  const normalizedDefaultBody = useMemo(
    () => normalizeNoteBody(defaultBody),
    [defaultBody],
  )
  const { colorScheme } = useColorScheme()
  const isDark = colorScheme === "dark"
  const insets = useSafeAreaInsets()
  const editorColor = useThemeColor({}, "text")
  const currentBodyRef = useRef(normalizedDefaultBody)
  const hydratedNoteIdRef = useRef(noteId)
  const selectionRef = useRef({ start: 0, end: 0 })
  const decoratorRef = useRef<MarkdownDecoratorRef>(null)
  const [body, setBody] = useState(normalizedDefaultBody)
  // On Android the input is uncontrolled: it starts from the note's body and
  // JavaScript only listens. Sending every change back would make native
  // replace the whole text with an identical copy after each keystroke.
  const [initialBody, setInitialBody] = useState({
    noteId,
    body: normalizedDefaultBody,
  })
  if (initialBody.noteId !== noteId) {
    setInitialBody({ noteId, body: normalizedDefaultBody })
  }
  // Selection to apply together with the next body, so the cursor lands in the
  // new text instead of being set before native has received it.
  const [pendingSelection, setPendingSelection] = useState<TextSelection>()
  const [formats, setFormats] = useState(NO_MARKDOWN_FORMATS)
  const [toolbarHeight, setToolbarHeight] = useState(0)
  const dictation = useDictation()

  useEffect(() => {
    // Saving updates the cached body for this note. Keep the live draft,
    // cursor and scroll position, including edits made while saving.
    if (hydratedNoteIdRef.current === noteId) return
    hydratedNoteIdRef.current = noteId
    currentBodyRef.current = normalizedDefaultBody
    selectionRef.current = { start: 0, end: 0 }
    setBody(normalizedDefaultBody)
    setFormats(NO_MARKDOWN_FORMATS)
    setPendingSelection(undefined)
  }, [normalizedDefaultBody, noteId])

  const handleBodyChange = useCallback(
    (nextBody: string) => {
      const normalizedBody = normalizeNoteBody(nextBody)
      currentBodyRef.current = normalizedBody
      if (!hasNativeFormatting()) setBody(normalizedBody)
      onBodyChange(normalizedBody)
    },
    [onBodyChange],
  )

  const handleSelectionChange = useCallback(
    (event: TextInputSelectionChangeEvent) => {
      const nextSelection = event.nativeEvent.selection
      selectionRef.current = nextSelection
      setPendingSelection(undefined)
      // On Android the decorator reports formats itself, through onFormatsChange.
      if (hasNativeFormatting()) return
      const nextFormats = getMarkdownFormats(
        currentBodyRef.current,
        nextSelection,
      )
      setFormats((currentFormats) =>
        areMarkdownFormatsEqual(currentFormats, nextFormats)
          ? currentFormats
          : nextFormats,
      )
    },
    [],
  )

  const handleToolbarLayout = useCallback((event: LayoutChangeEvent) => {
    const nextToolbarHeight = Math.ceil(event.nativeEvent.layout.height)
    setToolbarHeight(currentToolbarHeight =>
      currentToolbarHeight === nextToolbarHeight
        ? currentToolbarHeight
        : nextToolbarHeight,
    )
  }, [])

  const handleFormatsChange = useCallback(
    (event: { nativeEvent: MarkdownFormats }) => {
      setFormats(event.nativeEvent)
    },
    [],
  )

  const applyEdit = useCallback((result: MarkdownEditResult) => {
    currentBodyRef.current = result.body
    selectionRef.current = result.selection
    setBody(result.body)
    setFormats(getMarkdownFormats(result.body, result.selection))
    setPendingSelection(result.selection)
    onBodyChange(result.body)
  }, [onBodyChange])

  const handleToggleFormat = useCallback((format: MarkdownFormat) => {
    // The decorator edits the text itself, so the change arrives as
    // onChangeText like typing does.
    if (hasNativeFormatting()) {
      void decoratorRef.current?.toggleFormat(format)
      return
    }
    applyEdit(
      toggleMarkdownFormat(currentBodyRef.current, selectionRef.current, format),
    )
  }, [applyEdit])

  const handleDictate = useCallback(async () => {
    if (dictation.status === "idle") {
      await dictation.start()
      return
    }
    const dictatedNoteId = hydratedNoteIdRef.current
    const text = await dictation.stop()
    if (!text) return
    if (hydratedNoteIdRef.current !== dictatedNoteId) {
      Alert.alert(
        t("editor.dictationDiscardedTitle"),
        t("editor.dictationDiscardedMessage"),
      )
      return
    }
    const result = insertDictation(
      currentBodyRef.current,
      selectionRef.current,
      text,
    )
    if (hasNativeFormatting()) {
      void decoratorRef.current?.insertText(result.inserted)
      return
    }
    applyEdit(result)
  }, [applyEdit, dictation, t])

  const cursorColor = "#94a3b8"
  const selectionColor = isDark
    ? "rgba(51, 65, 85, 0.72)"
    : "rgba(148, 163, 184, 0.36)"
  const textInputStyle = useMemo(
    () => [
      styles.editor,
      {
        color: editorColor,
        paddingBottom: getEditorBottomPadding(toolbarHeight, insets.bottom),
      },
    ],
    [editorColor, insets.bottom, toolbarHeight],
  )

  return (
    <KeyboardAvoidingView
      behavior="padding"
      className="flex-1"
      keyboardVerticalOffset={0}>
      <View className="flex-1" style={styles.editorViewport}>
        <MarkdownDecorator
          ref={decoratorRef}
          markdownStyle={MARKDOWN_STYLES[isDark ? "dark" : "light"]}
          onFormatsChange={handleFormatsChange}
          style={styles.decorator}>
          <TextInput
            key={noteId}
            autoComplete="off"
            autoCorrect={false}
            multiline
            onChangeText={handleBodyChange}
            onSelectionChange={handleSelectionChange}
            placeholder={t("editor.startWriting")}
            placeholderTextColor="#71717a"
            selection={pendingSelection}
            cursorColor={cursorColor}
            selectionColor={selectionColor}
            selectionHandleColor={cursorColor}
            spellCheck={false}
            style={textInputStyle}
            textAlignVertical="top"
            {...(hasNativeFormatting()
              ? { defaultValue: initialBody.body }
              : { value: body })}
          />
        </MarkdownDecorator>
        <MarkdownToolbar
          color={color}
          formats={formats}
          bottomInset={insets.bottom}
          onLayout={handleToolbarLayout}
          onToggleFormat={handleToggleFormat}
          canDictate={dictation.available}
          dictationStatus={dictation.status}
          onDictate={handleDictate}
          onCancelDictation={dictation.cancel}
        />
      </View>
    </KeyboardAvoidingView>
  )
}

export const NoteEditorBody = memo(
  NoteEditorBodyComponent,
  areNoteEditorBodyPropsEqual,
)

const styles = StyleSheet.create({
  editor: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 20,
    paddingBottom: 24,
    fontSize: 16,
    lineHeight: 24,
    backgroundColor: "transparent",
    textAlignVertical: "top",
  },
  editorViewport: {
    overflow: "hidden",
  },
  decorator: {
    flex: 1,
  },
})
