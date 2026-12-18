import type {
  MarkdownFormat,
  MarkdownFormats,
} from "@/modules/markdown-editor"

import { getInlineFormats, toggleInlineMarkdown } from "./inlineMarkdown"
import {
  cycleHeadingMarkdown,
  headingLevel,
  isBlockquote,
  toggleBlockquoteMarkdown,
} from "./lineMarkdown"
import {
  clampSelection,
  type MarkdownEditResult,
  type TextSelection,
} from "./markdownEdit"

// Toolbar formatting for editors that show the markdown as plain text (iOS,
// web). On Android the markdown decorator does this natively.

export const NO_MARKDOWN_FORMATS: MarkdownFormats = {
  bold: false,
  italic: false,
  strikethrough: false,
  heading: 0,
  blockquote: false,
}

export function getMarkdownFormats(
  body: string,
  selection: TextSelection
): MarkdownFormats {
  const { start } = clampSelection(selection, body.length)
  return {
    ...getInlineFormats(body, selection),
    heading: headingLevel(body, start),
    blockquote: isBlockquote(body, start),
  }
}

export function toggleMarkdownFormat(
  body: string,
  selection: TextSelection,
  format: MarkdownFormat
): MarkdownEditResult {
  const clamped = clampSelection(selection, body.length)
  if (format === "heading") return cycleHeadingMarkdown(body, clamped)
  if (format === "blockquote") return toggleBlockquoteMarkdown(body, clamped)
  return toggleInlineMarkdown(body, clamped, format)
}

export function areMarkdownFormatsEqual(
  a: MarkdownFormats,
  b: MarkdownFormats
): boolean {
  return (
    a.bold === b.bold &&
    a.italic === b.italic &&
    a.strikethrough === b.strikethrough &&
    a.heading === b.heading &&
    a.blockquote === b.blockquote
  )
}
