import type { MarkdownEditResult, TextSelection } from "./markdownEdit"

// Headings and quotes, the formats set by a prefix at the start of a line.
// Mirrors MarkdownLineRules.kt in the Android markdown editor.

// The toolbar cycles plain text -> # -> ## -> ### -> plain text.
export const MAX_TOOLBAR_HEADING = 3

const HEADING = /^(#{1,6})(?: +|$)/
const BLOCKQUOTE = /^ {0,3}(> ?)+/

export function lineBounds(body: string, position: number) {
  const start = body.lastIndexOf("\n", position - 1) + 1
  const newline = body.indexOf("\n", position)
  return { start, end: newline === -1 ? body.length : newline }
}

/** Length of a line's heading or quote marker; 0 without one. */
export function linePrefixLength(line: string): number {
  return (HEADING.exec(line) ?? BLOCKQUOTE.exec(line))?.[0].length ?? 0
}

export function headingLevel(body: string, position: number): number {
  const { start, end } = lineBounds(body, position)
  return HEADING.exec(body.slice(start, end))?.[1].length ?? 0
}

export function isBlockquote(body: string, position: number): boolean {
  const { start, end } = lineBounds(body, position)
  return BLOCKQUOTE.test(body.slice(start, end))
}

/** Moves the selected lines to the next heading level, after the last back to plain text. */
export function cycleHeadingMarkdown(
  body: string,
  selection: TextSelection
): MarkdownEditResult {
  const level = headingLevel(body, selection.start)
  const prefix =
    level >= MAX_TOOLBAR_HEADING ? "" : `${"#".repeat(level + 1)} `
  return setLinePrefix(body, selection, prefix)
}

export function toggleBlockquoteMarkdown(
  body: string,
  selection: TextSelection
): MarkdownEditResult {
  const prefix = isBlockquote(body, selection.start) ? "" : "> "
  return setLinePrefix(body, selection, prefix)
}

// Replaces the heading or quote prefix of every selected line with `prefix`.
// Blank lines in a selection of several lines are left alone.
function setLinePrefix(
  body: string,
  { start, end }: TextSelection,
  prefix: string
): MarkdownEditResult {
  const lines: { start: number; prefixLength: number; blank: boolean }[] = []
  let lineStart = body.lastIndexOf("\n", start - 1) + 1
  while (true) {
    const newline = body.indexOf("\n", lineStart)
    const line = body.slice(lineStart, newline === -1 ? body.length : newline)
    lines.push({
      start: lineStart,
      prefixLength: linePrefixLength(line),
      blank: line.trim() === "",
    })
    // A selection ending at a line's start doesn't include that line.
    if (
      newline === -1 ||
      newline >= end ||
      (newline + 1 === end && end > start)
    ) {
      break
    }
    lineStart = newline + 1
  }
  const changed = lines.filter(
    line =>
      (lines.length === 1 || !line.blank) &&
      body.slice(line.start, line.start + line.prefixLength) !== prefix
  )

  function map(position: number): number {
    let shift = 0
    for (const line of changed) {
      if (line.start > position) break
      // A position inside the replaced prefix lands after the new one.
      if (position < line.start + line.prefixLength) {
        return line.start + shift + prefix.length
      }
      shift += prefix.length - line.prefixLength
    }
    return position + shift
  }

  let nextBody = body
  for (const line of [...changed].reverse()) {
    nextBody =
      nextBody.slice(0, line.start) +
      prefix +
      nextBody.slice(line.start + line.prefixLength)
  }
  return { body: nextBody, selection: { start: map(start), end: map(end) } }
}
