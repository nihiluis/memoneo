import { describe, expect, it } from "vitest"

import type { MarkdownFormat } from "@/modules/markdown-editor"

import {
  getMarkdownFormats,
  NO_MARKDOWN_FORMATS,
  toggleMarkdownFormat,
} from "./markdownFormatting"
import type { TextSelection } from "./markdownEdit"

// `‸` is the cursor and `«…»` the selection, as in the markdown editor's
// fixtures/editing.json.
function parse(notation: string): { body: string; selection: TextSelection } {
  const cursor = notation.indexOf("‸")
  if (cursor >= 0) {
    return {
      body: notation.replace("‸", ""),
      selection: { start: cursor, end: cursor },
    }
  }
  const start = notation.indexOf("«")
  const end = notation.indexOf("»") - 1
  return {
    body: notation.replace("«", "").replace("»", ""),
    selection: { start, end },
  }
}

function render(body: string, { start, end }: TextSelection): string {
  if (start === end) return body.slice(0, start) + "‸" + body.slice(start)
  return (
    body.slice(0, start) +
    "«" +
    body.slice(start, end) +
    "»" +
    body.slice(end)
  )
}

function toggle(notation: string, ...formats: MarkdownFormat[]): string {
  let { body, selection } = parse(notation)
  for (const format of formats) {
    ;({ body, selection } = toggleMarkdownFormat(body, selection, format))
  }
  return render(body, selection)
}

function formatsAt(notation: string) {
  const { body, selection } = parse(notation)
  return getMarkdownFormats(body, selection)
}

describe("toggleMarkdownFormat inline formats", () => {
  it.each([
    ["wraps a selection in bold", "Some «text»", ["bold"], "Some **«text»**"],
    ["inserts markers at the cursor", "Some ‸text", ["bold"], "Some **‸**text"],
    ["removes empty markers when pressed again", "Some ‸text", ["bold", "bold"], "Some ‸text"],
    ["unwraps a whole bold span", "Some **«text»**", ["bold"], "Some «text»"],
    ["unbolds part of a bold span", "**ab«cd»ef**", ["bold"], "**ab**«cd»**ef**"],
    ["removes bold around the cursor", "**ab‸cd**", ["bold"], "ab‸cd"],
    ["steps out at the end of bold text", "**ab‸** c", ["bold"], "**ab**‸ c"],
    ["leaves spaces outside the markers", "a« word »b", ["bold"], "a **«word»** b"],
    ["merges bold inside the selection", "«a **b** c»", ["bold"], "**«a b c»**"],
    ["wraps a selection in italic", "a «word» b", ["italic"], "a *«word»* b"],
    ["unwraps italic", "a *«word»* b", ["italic"], "a «word» b"],
    ["adds italic inside bold", "**«word»**", ["italic"], "***«word»***"],
    ["unbolds bold italic text", "***«word»***", ["bold"], "*«word»*"],
    ["un-italics bold italic text", "***«word»***", ["italic"], "**«word»**"],
    ["combines empty bold and italic markers", "a ‸", ["bold", "italic"], "a ***‸***"],
    ["drops one of two empty formats", "a ‸", ["bold", "italic", "bold"], "a *‸*"],
    ["nests empty strikethrough outside bold", "a ‸", ["bold", "strikethrough"], "a ~~**‸**~~"],
    ["wraps a selection in strikethrough", "a «word» b", ["strikethrough"], "a ~~«word»~~ b"],
    ["removes strikethrough around the cursor", "~~ab‸cd~~", ["strikethrough"], "ab‸cd"],
  ] as const)("%s", (_, before, formats, expected) => {
    expect(toggle(before, ...formats)).toBe(expected)
  })
})

describe("toggleMarkdownFormat line formats", () => {
  it.each([
    ["turns a line into a heading", "Ti‸tle", ["heading"], "# Ti‸tle"],
    ["goes one heading level down", "# Ti‸tle", ["heading"], "## Ti‸tle"],
    ["cycles back to plain text after level 3", "### Ti‸tle", ["heading"], "Ti‸tle"],
    ["cycles through all levels", "Ti‸tle", ["heading", "heading", "heading", "heading"], "Ti‸tle"],
    ["only changes the cursor's line", "a\nb‸\nc", ["heading"], "a\n# b‸\nc"],
    ["replaces a quote with a heading", "> qu‸ote", ["heading"], "# qu‸ote"],
    ["moves a cursor inside the prefix after it", "#‸# Title", ["heading"], "### ‸Title"],
    ["quotes a line", "wo‸rds", ["blockquote"], "> wo‸rds"],
    ["unquotes a line", "> wo‸rds", ["blockquote"], "wo‸rds"],
    ["quotes selected lines, skipping blank ones", "«a\n\nb»", ["blockquote"], "> «a\n\n> b»"],
    ["leaves out a line the selection ends at the start of", "«a\n»b", ["blockquote"], "> «a\n»b"],
  ] as const)("%s", (_, before, formats, expected) => {
    expect(toggle(before, ...formats)).toBe(expected)
  })
})

describe("getMarkdownFormats", () => {
  it("reports nothing for plain text", () => {
    expect(formatsAt("plain ‸text")).toEqual(NO_MARKDOWN_FORMATS)
  })

  it("detects inline formats around the cursor", () => {
    expect(formatsAt("Some **bo‸ld** text").bold).toBe(true)
    expect(formatsAt("Some **bold** te‸xt").bold).toBe(false)
    expect(formatsAt("***wo‸rd***")).toMatchObject({ bold: true, italic: true })
    expect(formatsAt("~~wo‸rd~~").strikethrough).toBe(true)
    expect(formatsAt("_wo‸rd_").italic).toBe(true)
    expect(formatsAt("`**a‸b**`").bold).toBe(false)
  })

  it("counts empty markers at the cursor as the formats typed next", () => {
    expect(formatsAt("a **‸**")).toMatchObject({ bold: true, italic: false })
    expect(formatsAt("a ~~*‸*~~")).toMatchObject({
      italic: true,
      strikethrough: true,
    })
  })

  it("detects the heading level and quotes of the cursor's line", () => {
    expect(formatsAt("a\n## Ti‸tle").heading).toBe(2)
    expect(formatsAt("## Title\nb‸").heading).toBe(0)
    expect(formatsAt("> qu‸ote").blockquote).toBe(true)
  })
})
