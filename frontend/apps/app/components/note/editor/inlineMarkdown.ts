import type { InlineMarkdownFormat } from "@/modules/markdown-editor"

import { lineBounds, linePrefixLength } from "./lineMarkdown"
import {
  clampSelection,
  type MarkdownEditResult,
  type TextSelection,
} from "./markdownEdit"

// Bold, italic and strikethrough for editors that show the markdown as plain
// text. Spans are found like MarkdownParser.kt and toggled like
// MarkdownEditRules.toggle in the Android markdown editor.

export const INLINE_FORMATS: InlineMarkdownFormat[] = [
  "bold",
  "italic",
  "strikethrough",
]

const MARKERS: Record<InlineMarkdownFormat, string> = {
  bold: "**",
  italic: "*",
  strikethrough: "~~",
}

// Formats written together nest in this order, outermost first.
const NESTING: InlineMarkdownFormat[] = ["strikethrough", "bold", "italic"]

const CODE_SPAN = /(`+)(.+?)\1/g
const LINK = /\[([^\]\n]+)\]\(([^)\s]+)\)/g
const DELIMITED: [RegExp, number, InlineMarkdownFormat][] = [
  [/\*\*(?=\S)(.+?)(?<=\S)\*\*/g, 2, "bold"],
  [/(?<![\p{L}\p{N}_])__(?=\S)(.+?)(?<=\S)__(?![\p{L}\p{N}_])/gu, 2, "bold"],
  [/~~(?=\S)(.+?)(?<=\S)~~/g, 2, "strikethrough"],
  [/(?<!\*)\*(?=[^\s*])(.+?)(?<=[^\s*])\*(?!\*)/g, 1, "italic"],
  [
    /(?<![\p{L}\p{N}_])_(?=[^\s_])(.+?)(?<=[^\s_])_(?![\p{L}\p{N}_])/gu,
    1,
    "italic",
  ],
]

// Marks a character as consumed so later passes skip it.
const CONSUMED = "\u0000"

type InlineSpan = {
  format: InlineMarkdownFormat
  openStart: number
  openEnd: number
  closeStart: number
  closeEnd: number
}

/** The formatted spans on the line containing `position`, sorted by start. */
export function findInlineSpans(body: string, position: number): InlineSpan[] {
  const bounds = lineBounds(body, position)
  const line = body.slice(bounds.start, bounds.end)
  const work = line.split("")
  const consume = (start: number, end: number) => {
    for (let i = start; i < end; i++) work[i] = CONSUMED
  }
  const from = linePrefixLength(line)
  consume(0, from)

  // Code spans first: nothing inside them is markdown.
  for (const match of line.matchAll(CODE_SPAN)) {
    if (match.index < from) continue
    consume(match.index, match.index + match[0].length)
  }
  for (const match of work.join("").matchAll(LINK)) {
    const textEnd = match.index + 1 + match[1].length
    consume(match.index, match.index + 1)
    consume(textEnd, match.index + match[0].length)
  }

  const spans: InlineSpan[] = []
  for (const [regex, markerLength, format] of DELIMITED) {
    for (const match of work.join("").matchAll(regex)) {
      const start = match.index
      const end = start + match[0].length
      spans.push({
        format,
        openStart: bounds.start + start,
        openEnd: bounds.start + start + markerLength,
        closeStart: bounds.start + end - markerLength,
        closeEnd: bounds.start + end,
      })
      consume(start, start + markerLength)
      consume(end - markerLength, end)
    }
  }
  return spans.sort((a, b) => a.openStart - b.openStart)
}

export function getInlineFormats(
  body: string,
  selection: TextSelection
): Record<InlineMarkdownFormat, boolean> {
  const { start, end } = clampSelection(selection, body.length)
  const spans = findInlineSpans(body, start)
  const pending = start === end ? emptyPairAt(body, start).formats : undefined
  const active = (format: InlineMarkdownFormat) =>
    !!pending?.has(format) || !!enclosingSpan(spans, format, start, end)
  return {
    bold: active("bold"),
    italic: active("italic"),
    strikethrough: active("strikethrough"),
  }
}

/**
 * Toggles a format on the selection. Without one it adds or removes empty
 * markers at the cursor, for the text typed next.
 */
export function toggleInlineMarkdown(
  body: string,
  selection: TextSelection,
  format: InlineMarkdownFormat
): MarkdownEditResult {
  const { start, end } = clampSelection(selection, body.length)
  const spans = findInlineSpans(body, start)
  // Empty markers like `***‸***` parse as formatted markers; they come first.
  const pair = start === end ? emptyPairAt(body, start) : undefined
  const span = pair?.formats.size
    ? undefined
    : enclosingSpan(spans, format, start, end)

  if (span) {
    const openText = body.slice(span.openStart, span.openEnd)
    const closeText = body.slice(span.closeStart, span.closeEnd)
    // Other formats' markers may sit between the span and the selection, as in `***b***`.
    const atOpen = atOpenEdge(spans, span, start)
    const atClose = atCloseEdge(spans, span, end)
    if (start === end) {
      // At an edge: step out of the formatted text without changing it.
      if (atClose) return { body, selection: cursor(span.closeEnd) }
      if (atOpen) return { body, selection: cursor(span.openStart) }
      return {
        body:
          body.slice(0, span.openStart) +
          body.slice(span.openEnd, span.closeStart) +
          body.slice(span.closeEnd),
        selection: cursor(start - openText.length),
      }
    }
    // Unformat the selection: end the formatting before it and reopen it after.
    const nextBody =
      body.slice(0, atOpen ? span.openStart : start) +
      (atOpen ? body.slice(span.openEnd, start) : closeText) +
      body.slice(start, end) +
      (atClose ? body.slice(end, span.closeStart) : openText) +
      body.slice(atClose ? span.closeEnd : end)
    const shift = atOpen ? -openText.length : closeText.length
    return { body: nextBody, selection: { start: start + shift, end: end + shift } }
  }

  if (pair) {
    const formats = new Set(pair.formats)
    if (formats.has(format)) formats.delete(format)
    else formats.add(format)
    const open = NESTING.filter(f => formats.has(f))
      .map(f => MARKERS[f])
      .join("")
    const close = [...open].reverse().join("")
    return {
      body: body.slice(0, pair.start) + open + close + body.slice(pair.end),
      selection: cursor(pair.start + open.length),
    }
  }

  // Format the selection, leaving surrounding whitespace outside the markers.
  let s = start
  let e = end
  while (s < e && /\s/.test(body[s])) s++
  while (e > s && /\s/.test(body[e - 1])) e--
  if (s === e) return { body, selection: { start, end } }

  // Spans of the same format inside the selection would end it early.
  const removed: [number, number][] = spans
    .filter(
      inner =>
        inner.format === format && inner.openStart >= s && inner.closeEnd <= e
    )
    .flatMap(inner => [
      [inner.openStart, inner.openEnd] as [number, number],
      [inner.closeStart, inner.closeEnd] as [number, number],
    ])
    .sort((a, b) => a[0] - b[0])
  let inner = ""
  let last = s
  for (const [markerStart, markerEnd] of removed) {
    inner += body.slice(last, markerStart)
    last = markerEnd
  }
  inner += body.slice(last, e)
  const marker = MARKERS[format]
  return {
    body: body.slice(0, s) + marker + inner + marker + body.slice(e),
    selection: { start: s + marker.length, end: s + marker.length + inner.length },
  }
}

function cursor(position: number): TextSelection {
  return { start: position, end: position }
}

// The outermost span of the format whose content contains [start, end].
function enclosingSpan(
  spans: InlineSpan[],
  format: InlineMarkdownFormat,
  start: number,
  end: number
): InlineSpan | undefined {
  return spans.find(
    span =>
      span.format === format && span.openEnd <= start && span.closeStart >= end
  )
}

// Only opening markers lie between the span's open marker and position.
function atOpenEdge(spans: InlineSpan[], span: InlineSpan, position: number) {
  let p = position
  while (p > span.openEnd) {
    const opener = spans.find(other => other.openEnd === p)
    if (!opener) return false
    p = opener.openStart
  }
  return p === span.openEnd
}

// Only closing markers lie between position and the span's close marker.
function atCloseEdge(spans: InlineSpan[], span: InlineSpan, position: number) {
  let p = position
  while (p < span.closeStart) {
    const closer = spans.find(other => other.closeStart === p)
    if (!closer) return false
    p = closer.closeEnd
  }
  return p === span.closeStart
}

// Empty markers around the cursor, like `**‸**` after pressing bold, and the
// formats they stand for. Without such markers the range is empty.
function emptyPairAt(body: string, position: number) {
  const none = {
    start: position,
    end: position,
    formats: new Set<InlineMarkdownFormat>(),
  }
  let start = position
  while (start > 0 && "*~".includes(body[start - 1])) start--
  let end = position
  while (end < body.length && "*~".includes(body[end])) end++
  const before = body.slice(start, position)
  if (before !== [...body.slice(position, end)].reverse().join("")) return none
  const stars = before.split("*").length - 1
  const tildes = before.split("~").length - 1
  if (stars > 3 || (tildes !== 0 && tildes !== 2)) return none
  const formats = new Set<InlineMarkdownFormat>()
  if (stars >= 2) formats.add("bold")
  if (stars % 2 === 1) formats.add("italic")
  if (tildes === 2) formats.add("strikethrough")
  return { start, end, formats }
}
