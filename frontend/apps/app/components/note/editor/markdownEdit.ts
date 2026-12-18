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
