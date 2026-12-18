import type { Ref } from "react"
import type { ViewProps } from "react-native"

export type MarkdownStyle = {
  /** Font sizes for heading levels 1-6. */
  headingFontSizes?: number[]
  /** Hex colors, e.g. "#71717a". */
  syntaxColor?: string
  linkColor?: string
  codeBackgroundColor?: string
  blockquoteColor?: string
}

/** Formatting at the cursor, for the toolbar. */
export type MarkdownFormats = {
  bold: boolean
  italic: boolean
  strikethrough: boolean
  /** Heading level 1-6 of the cursor's line; 0 when it is no heading. */
  heading: number
  blockquote: boolean
}

export type InlineMarkdownFormat = "bold" | "italic" | "strikethrough"

export type MarkdownFormat = InlineMarkdownFormat | "heading" | "blockquote"

export type MarkdownDecoratorRef = {
  /**
   * Inline formats toggle on the selection; without one, on the next typed
   * text. "heading" cycles the selected lines through levels 1-3 and back to
   * plain text, "blockquote" toggles a quote.
   */
  toggleFormat: (format: MarkdownFormat) => Promise<void>
  /** Replaces the selection with `text`, as if pasted. */
  insertText: (text: string) => Promise<void>
}

export type MarkdownDecoratorProps = ViewProps & {
  /** Wrap exactly one TextInput. */
  children: React.ReactNode
  markdownStyle?: MarkdownStyle
  /** Android only. */
  onFormatsChange?: (event: { nativeEvent: MarkdownFormats }) => void
  /** Android only. */
  ref?: Ref<MarkdownDecoratorRef>
}
