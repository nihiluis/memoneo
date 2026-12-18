import { beforeEach, describe, expect, it, vi } from "vitest"
import { testingLibrary } from "../../../test/react-native-testing"

vi.mock("react-native-keyboard-controller", async () => ({
  KeyboardAvoidingView: (await import("react-native")).View,
}))
vi.mock("react-native-safe-area-context", () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}))
vi.mock("@/hooks/useColorScheme", () => ({
  useColorScheme: () => ({ colorScheme: "light" }),
}))
vi.mock("@/hooks/useThemeColor", () => ({ useThemeColor: () => "#18181b" }))
vi.mock("./MarkdownToolbar", async () => {
  const React = await import("react")
  return {
    MarkdownToolbar: (props: Record<string, unknown>) =>
      React.createElement("MarkdownToolbar", props),
  }
})
vi.mock("./useDictation", () => ({
  useDictation: () => ({
    available: true,
    status: "idle",
    start: vi.fn(),
    stop: vi.fn(),
    cancel: vi.fn(),
  }),
}))
const nativeToggleFormat = vi.fn(async (_format: string) => {})
vi.mock("@/modules/markdown-editor", async () => {
  const React = await import("react")
  return {
    MarkdownDecorator: ({ ref, ...props }: Record<string, unknown>) => {
      React.useImperativeHandle(ref as React.Ref<unknown>, () => ({
        toggleFormat: nativeToggleFormat,
      }))
      return React.createElement("MarkdownDecorator", props)
    },
  }
})

const { Platform } = await import("react-native")
const { NoteEditorBody } = await import("./NoteEditorBody")
const { render, fireEvent } = testingLibrary
const longBody = Array.from({ length: 40 }, (_, i) => `Line ${i + 1}`).join("\n")
beforeEach(() => {
  vi.stubGlobal("__DEV__", false)
  Platform.OS = "ios"
  nativeToggleFormat.mockClear()
})

describe("NoteEditorBody save hydration", () => {
  it("preserves the scrolled draft when saving at the bottom", async () => {
    const props = { noteId: "note-1", defaultBody: longBody, onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const draft = `${longBody}\n- `
    const input = () => result.getByPlaceholderText("Start writing...")
    await fireEvent.changeText(input(), draft)
    await fireEvent(input(), "selectionChange", {
      nativeEvent: { selection: { start: draft.length, end: draft.length } },
    })
    await result.rerender(<NoteEditorBody {...props} defaultBody={draft} />)
    expect(input().props.value).toBe(draft)
  })

  it("keeps edits typed while a save is pending", async () => {
    const props = { noteId: "note-1", defaultBody: longBody, onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const savedBody = `${longBody}\n- `
    const draft = `${savedBody}more text`
    await fireEvent.changeText(result.getByPlaceholderText("Start writing..."), draft)
    await result.rerender(<NoteEditorBody {...props} defaultBody={savedBody} />)
    expect(result.getByPlaceholderText("Start writing...").props.value).toBe(draft)
  })

  it("hydrates the body when switching notes", async () => {
    const props = { noteId: "note-1", defaultBody: longBody, onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    await result.rerender(<NoteEditorBody {...props} noteId="note-2" defaultBody="Another note" />)
    expect(result.getByPlaceholderText("Start writing...").props.value).toBe("Another note")
  })
})

describe("NoteEditorBody markdown styling", () => {
  it("wraps the input in the markdown decorator with the theme's style", async () => {
    const props = { noteId: "note-1", defaultBody: "# Title", onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const input = result.getByPlaceholderText("Start writing...")
    expect(input.parent?.props.markdownStyle).toMatchObject({
      headingFontSizes: [26, 22, 19, 17, 16, 16],
      syntaxColor: "#a1a1aa",
    })
    expect(input.props.style).toContainEqual(expect.objectContaining({ color: "#18181b" }))
  })
})

describe("NoteEditorBody format toggles", () => {
  it("places the cursor between the inserted markers together with the new text", async () => {
    const props = { noteId: "note-1", defaultBody: "tail", onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const input = () => result.getByPlaceholderText("Start writing...")
    await fireEvent(input(), "selectionChange", {
      nativeEvent: { selection: { start: 4, end: 4 } },
    })
    const toolbar = () => result.container.queryAll(node => node.type === "MarkdownToolbar")[0]
    await testingLibrary.act(() => (toolbar().props.onToggleFormat as (format: string) => void)("bold"))
    expect(input().props.value).toBe("tail****")
    expect(input().props.selection).toEqual({ start: 6, end: 6 })
    expect(props.onBodyChange).toHaveBeenCalledWith("tail****")
    expect(toolbar().props.formats).toMatchObject({ bold: true, italic: false })
  })

  it("turns the cursor's line into a heading and shows its level", async () => {
    const props = { noteId: "note-1", defaultBody: "Title", onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const input = () => result.getByPlaceholderText("Start writing...")
    await fireEvent(input(), "selectionChange", {
      nativeEvent: { selection: { start: 2, end: 2 } },
    })
    const toolbar = () => result.container.queryAll(node => node.type === "MarkdownToolbar")[0]
    await testingLibrary.act(() => (toolbar().props.onToggleFormat as (format: string) => void)("heading"))
    expect(input().props.value).toBe("# Title")
    expect(input().props.selection).toEqual({ start: 4, end: 4 })
    expect(toolbar().props.formats).toMatchObject({ heading: 1 })
  })
})

describe("NoteEditorBody native formatting", () => {
  it("leaves formatting to the decorator and shows the state it reports", async () => {
    Platform.OS = "android"
    const props = { noteId: "note-1", defaultBody: "tail", onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const toolbar = () => result.container.queryAll(node => node.type === "MarkdownToolbar")[0]
    const decorator = result.container.queryAll(node => node.type === "MarkdownDecorator")[0]

    await testingLibrary.act(() => (toolbar().props.onToggleFormat as (format: string) => void)("italic"))
    expect(nativeToggleFormat).toHaveBeenCalledWith("italic")
    expect(result.getByPlaceholderText("Start writing...").props.defaultValue).toBe("tail")
    expect(props.onBodyChange).not.toHaveBeenCalled()

    const reported = { bold: true, italic: false, strikethrough: false, heading: 2, blockquote: false }
    await testingLibrary.act(() =>
      (decorator.props.onFormatsChange as (event: unknown) => void)({
        nativeEvent: reported,
      }),
    )
    expect(toolbar().props.formats).toEqual(reported)
  })

  it("leaves the input uncontrolled so changes aren't sent back", async () => {
    Platform.OS = "android"
    const props = { noteId: "note-1", defaultBody: "start", onBodyChange: vi.fn() }
    const result = await render(<NoteEditorBody {...props} />)
    const input = () => result.getByPlaceholderText("Start writing...")
    expect(input().props.value).toBeUndefined()
    expect(input().props.defaultValue).toBe("start")

    await fireEvent.changeText(input(), "start typed")
    expect(props.onBodyChange).toHaveBeenCalledWith("start typed")
    expect(input().props.defaultValue).toBe("start")

    // Saving updates defaultBody for the same note; the live text stays.
    await result.rerender(<NoteEditorBody {...props} defaultBody="start typed" />)
    expect(input().props.defaultValue).toBe("start")

    await result.rerender(<NoteEditorBody {...props} noteId="note-2" defaultBody="Another note" />)
    expect(input().props.defaultValue).toBe("Another note")
  })
})
