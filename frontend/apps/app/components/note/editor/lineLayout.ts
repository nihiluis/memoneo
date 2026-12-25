export type LineLayout = { text: string; top: number; height: number }

const COPIED_STYLES = [
  "boxSizing", "fontFamily", "fontSize", "fontWeight", "letterSpacing", "lineHeight",
  "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "tabSize",
] as const

/**
 * Where each line of a textarea is, from the top of its text. A textarea does
 * not tell, so its text is laid out again in a hidden copy of it.
 */
export function measureLines(field: HTMLTextAreaElement): LineLayout[] {
  const copy = document.createElement("div")
  const style = getComputedStyle(field)
  for (const name of COPIED_STYLES) copy.style[name] = style[name]
  Object.assign(copy.style, {
    position: "absolute",
    visibility: "hidden",
    top: "0",
    left: "0",
    // Without the scrollbar, which also narrows the text.
    width: `${field.clientWidth}px`,
    whiteSpace: "pre-wrap",
    overflowWrap: "break-word",
  })
  const lines = field.value.split("\n").map(text => {
    const line = document.createElement("div")
    line.textContent = text || "\u200b"
    copy.append(line)
    return { text, line }
  })
  field.parentElement!.append(copy)
  const layout = lines.map(({ text, line }) => ({ text, top: line.offsetTop, height: line.offsetHeight }))
  copy.remove()
  return layout
}
