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
}

export type MarkdownDecoratorRef = {
  /** Bolds or unbolds the selection; without one, the next typed text. */
  toggleBold: () => Promise<void>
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
