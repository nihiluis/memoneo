export type TextSelection = {
  end: number
  start: number
}

export type MarkdownEditResult = {
  body: string
  selection: TextSelection
}

export function clampSelection(
  selection: TextSelection,
  bodyLength: number
): TextSelection {
  const start = Math.max(0, Math.min(selection.start, bodyLength))
  const end = Math.max(start, Math.min(selection.end, bodyLength))
  return { start, end }
}

/**
 * Replaces the selection with dictated text, separated from the words around
 * it by a space. `inserted` is the text that went in, spacing included.
 */
export function insertDictation(
  body: string,
  selection: TextSelection,
  text: string
): MarkdownEditResult & { inserted: string } {
  const { start, end } = clampSelection(selection, body.length)
  const before = body[start - 1]
  const after = body[end]
  const inserted =
    (before && !/\s/.test(before) ? " " : "") +
    text +
    (after && !/\s/.test(after) ? " " : "")
  const cursor = start + inserted.length
  return {
    body: body.slice(0, start) + inserted + body.slice(end),
    selection: { start: cursor, end: cursor },
    inserted,
  }
}
