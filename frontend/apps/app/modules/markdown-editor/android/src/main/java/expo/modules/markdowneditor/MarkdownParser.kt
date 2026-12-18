package expo.modules.markdowneditor

// Turns note markdown into styling ranges and hidden markers. The text itself
// is never changed; the formatter only lays spans over it. Offsets are UTF-16
// indices, the same as Kotlin/Java strings and JavaScript, so ranges match on
// every platform. Expected output for every platform's parser lives in
// fixtures/parser.json.

enum class MarkdownType(val id: String) {
  HEADING("heading"),
  BOLD("bold"),
  ITALIC("italic"),
  STRIKETHROUGH("strikethrough"),
  CODE("code"),
  CODE_BLOCK("codeBlock"),
  CODE_FENCE("codeFence"),
  BLOCKQUOTE("blockquote"),
  LINK("link"),
  SYNTAX("syntax"),
}

data class MarkdownRange(
  val type: MarkdownType,
  val start: Int,
  val length: Int,
  // Heading level (1-6); 0 for everything else.
  val level: Int = 0,
) {
  val end: Int get() = start + length
}

enum class MarkerRole(val id: String) {
  // Opens an inline pair: `**`, `[`, an opening backtick.
  OPEN("open"),
  // Closes an inline pair: `**`, `](url)`, a closing backtick.
  CLOSE("close"),
  // Starts a line and styles the rest of it: `## `, `> `.
  LINE("line"),
}

// Markdown syntax the editor hides. The cursor never rests inside a marker and
// editing rules (MarkdownEditRules) keep markers from being half deleted.
data class MarkdownMarker(
  val start: Int,
  val end: Int,
  val role: MarkerRole,
  // What the marker formats, e.g. BOLD for `**`, HEADING for `## `.
  val type: MarkdownType,
  // Shared by the OPEN and CLOSE marker of one pair; -1 for LINE markers.
  val pair: Int = -1,
)

data class ParsedMarkdown(
  val ranges: List<MarkdownRange>,
  // Sorted by start; markers never overlap.
  val markers: List<MarkdownMarker>,
)

object MarkdownParser {
  private val FENCE = Regex("^ {0,3}(`{3,}|~{3,})")
  private val HEADING = Regex("^(#{1,6})(?: +|$)")
  private val BLOCKQUOTE = Regex("^ {0,3}(> ?)+")
  private val CODE_SPAN = Regex("(`+)(.+?)\\1")
  private val LINK = Regex("\\[([^\\]\\n]+)]\\(([^)\\s]+)\\)")
  private val BOLD_STARS = Regex("\\*\\*(?=\\S)(.+?)(?<=\\S)\\*\\*")
  private val BOLD_UNDERSCORES = Regex("(?<![\\p{L}\\p{N}_])__(?=\\S)(.+?)(?<=\\S)__(?![\\p{L}\\p{N}_])")
  private val STRIKETHROUGH = Regex("~~(?=\\S)(.+?)(?<=\\S)~~")
  private val ITALIC_STAR = Regex("(?<!\\*)\\*(?=[^\\s*])(.+?)(?<=[^\\s*])\\*(?!\\*)")
  private val ITALIC_UNDERSCORE = Regex("(?<![\\p{L}\\p{N}_])_(?=[^\\s_])(.+?)(?<=[^\\s_])_(?![\\p{L}\\p{N}_])")

  // Characters every inline syntax needs.
  private const val INLINE_CHARS = "*_~`["

  // Marks a character as consumed so later inline passes skip it.
  private const val CONSUMED = '\u0000'

  fun parse(text: String): List<MarkdownRange> = parseDocument(text).ranges

  fun parseDocument(text: String): ParsedMarkdown {
    val out = Output()
    var fence: String? = null
    var lineStart = 0

    while (lineStart <= text.length) {
      val newline = text.indexOf('\n', lineStart)
      val lineEnd = if (newline == -1) text.length else newline
      val line = text.substring(lineStart, lineEnd)

      if (fence != null) {
        val closing = FENCE.find(line)
        if (closing != null && closing.groupValues[1].startsWith(fence)) {
          out.range(MarkdownType.CODE_FENCE, lineStart, line.length)
          fence = null
        } else {
          out.range(MarkdownType.CODE_BLOCK, lineStart, line.length)
        }
      } else {
        val opening = FENCE.find(line)
        if (opening != null) {
          fence = opening.groupValues[1].substring(0, 3)
          out.range(MarkdownType.CODE_FENCE, lineStart, line.length)
        } else {
          parseLine(line, lineStart, out)
        }
      }

      if (newline == -1) break
      lineStart = newline + 1
    }
    return ParsedMarkdown(out.ranges, out.markers.sortedBy { it.start })
  }

  private fun parseLine(line: String, offset: Int, out: Output) {
    HEADING.find(line)?.let { match ->
      lineBlock(line, offset, match.value.length, MarkdownType.HEADING, match.groupValues[1].length, out)
      return
    }
    BLOCKQUOTE.find(line)?.let { match ->
      lineBlock(line, offset, match.value.length, MarkdownType.BLOCKQUOTE, 0, out)
      return
    }
    parseInline(line, offset, 0, out)
  }

  // A line marker is only hidden once the line has content, so typing `# `
  // shows what was typed until the heading has text.
  private fun lineBlock(line: String, offset: Int, markerLength: Int, type: MarkdownType, level: Int, out: Output) {
    out.range(MarkdownType.SYNTAX, offset, markerLength)
    out.range(type, offset + markerLength, line.length - markerLength, level)
    if (line.length > markerLength) {
      out.markers.add(MarkdownMarker(offset, offset + markerLength, MarkerRole.LINE, type))
    }
    parseInline(line, offset, markerLength, out)
  }

  private fun parseInline(line: String, offset: Int, from: Int, out: Output) {
    // Most lines have no inline markdown; skip the regexes for them.
    if ((from until line.length).none { line[it] in INLINE_CHARS }) return
    val work = StringBuilder(line)
    for (i in 0 until from) work[i] = CONSUMED

    // Code spans first: nothing inside them is markdown.
    for (match in CODE_SPAN.findAll(line)) {
      if (match.range.first < from) continue
      val ticks = match.groupValues[1].length
      val start = match.range.first
      val end = match.range.last + 1
      out.pair(MarkdownType.CODE, offset + start, ticks, offset + end - ticks, ticks)
      out.range(MarkdownType.CODE, offset + start + ticks, end - start - 2 * ticks)
      consume(work, start, end)
    }

    // Links: style the text, hide the brackets and the URL.
    for (match in LINK.findAll(work)) {
      val start = match.range.first
      val end = match.range.last + 1
      val textEnd = start + 1 + match.groupValues[1].length
      out.pair(MarkdownType.LINK, offset + start, 1, offset + textEnd, end - textEnd)
      out.range(MarkdownType.LINK, offset + start + 1, textEnd - start - 1)
      consume(work, start, start + 1)
      consume(work, textEnd, end)
    }

    delimited(work, BOLD_STARS, 2, MarkdownType.BOLD, offset, out)
    delimited(work, BOLD_UNDERSCORES, 2, MarkdownType.BOLD, offset, out)
    delimited(work, STRIKETHROUGH, 2, MarkdownType.STRIKETHROUGH, offset, out)
    delimited(work, ITALIC_STAR, 1, MarkdownType.ITALIC, offset, out)
    delimited(work, ITALIC_UNDERSCORE, 1, MarkdownType.ITALIC, offset, out)
  }

  // Styles the content between a pair of delimiters and hides the delimiters.
  // Only the delimiters are consumed, so content stays visible to later passes
  // and `**bold _italic_**` nests.
  private fun delimited(
    work: StringBuilder,
    regex: Regex,
    markerLength: Int,
    type: MarkdownType,
    offset: Int,
    out: Output,
  ) {
    for (match in regex.findAll(work.toString())) {
      val start = match.range.first
      val end = match.range.last + 1
      out.pair(type, offset + start, markerLength, offset + end - markerLength, markerLength)
      out.range(type, offset + start + markerLength, end - start - 2 * markerLength)
      consume(work, start, start + markerLength)
      consume(work, end - markerLength, end)
    }
  }

  private fun consume(work: StringBuilder, start: Int, end: Int) {
    for (i in start until end) work[i] = CONSUMED
  }

  private class Output {
    val ranges = mutableListOf<MarkdownRange>()
    val markers = mutableListOf<MarkdownMarker>()
    private var nextPair = 0

    fun range(type: MarkdownType, start: Int, length: Int, level: Int = 0) {
      if (length > 0) ranges.add(MarkdownRange(type, start, length, level))
    }

    // Records an opening and closing marker as syntax ranges and as a pair.
    fun pair(type: MarkdownType, openStart: Int, openLength: Int, closeStart: Int, closeLength: Int) {
      val pair = nextPair++
      range(MarkdownType.SYNTAX, openStart, openLength)
      range(MarkdownType.SYNTAX, closeStart, closeLength)
      markers.add(MarkdownMarker(openStart, openStart + openLength, MarkerRole.OPEN, type, pair))
      markers.add(MarkdownMarker(closeStart, closeStart + closeLength, MarkerRole.CLOSE, type, pair))
    }
  }
}
