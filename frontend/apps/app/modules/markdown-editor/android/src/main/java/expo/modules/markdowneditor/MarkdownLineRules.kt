package expo.modules.markdowneditor

// Headings and quotes, the formats set by a prefix at the start of a line.
// Like MarkdownEditRules everything here is pure, so it is unit tested through
// fixtures/editing.json.
object MarkdownLineRules {
  // The toolbar cycles plain text -> # -> ## -> ### -> plain text.
  const val MAX_TOOLBAR_HEADING = 3

  private val HEADING = Regex("^(#{1,6})(?: +|$)")
  private val BLOCKQUOTE = Regex("^ {0,3}(> ?)+")

  fun headingLevel(text: String, pos: Int): Int =
    HEADING.find(lineAt(text, pos))?.groupValues?.get(1)?.length ?: 0

  fun isBlockquote(text: String, pos: Int): Boolean =
    BLOCKQUOTE.containsMatchIn(lineAt(text, pos))

  // Moves the selected lines to the next heading level, after the last back to plain text.
  fun cycleHeading(text: String, start: Int, end: Int): EditResult {
    val level = headingLevel(text, start)
    val prefix = if (level >= MAX_TOOLBAR_HEADING) "" else "#".repeat(level + 1) + " "
    return setPrefix(text, start, end, prefix)
  }

  fun toggleBlockquote(text: String, start: Int, end: Int): EditResult =
    setPrefix(text, start, end, if (isBlockquote(text, start)) "" else "> ")

  // Replaces the heading or quote prefix of every selected line with `prefix`.
  // Blank lines in a selection of several lines are left alone.
  private fun setPrefix(text: String, start: Int, end: Int, prefix: String): EditResult {
    // Start and old prefix length of each selected line.
    val lines = mutableListOf<Pair<Int, Int>>()
    val blank = mutableSetOf<Int>()
    var lineStart = text.lastIndexOf('\n', start - 1) + 1
    while (true) {
      val newline = text.indexOf('\n', lineStart)
      val line = text.substring(lineStart, if (newline == -1) text.length else newline)
      lines.add(lineStart to (HEADING.find(line) ?: BLOCKQUOTE.find(line))?.value.orEmpty().length)
      if (line.isBlank()) blank.add(lineStart)
      // A selection ending at a line's start doesn't include that line.
      if (newline == -1 || newline >= end || (newline + 1 == end && end > start)) break
      lineStart = newline + 1
    }
    val changed = lines.filter { (lineStart, old) ->
      (lines.size == 1 || lineStart !in blank) && text.substring(lineStart, lineStart + old) != prefix
    }

    fun map(pos: Int): Int {
      var shift = 0
      for ((lineStart, old) in changed) {
        if (lineStart > pos) break
        // A position inside the replaced prefix lands after the new one.
        if (pos < lineStart + old) return lineStart + shift + prefix.length
        shift += prefix.length - old
      }
      return pos + shift
    }

    // Last line first, so each op's offsets are still those of the original text.
    val ops = changed.reversed().map { (lineStart, old) -> TextOp(lineStart, lineStart + old, prefix) }
    return EditResult(ops, map(start), map(end))
  }

  private fun lineAt(text: String, pos: Int): String {
    val lineStart = text.lastIndexOf('\n', pos - 1) + 1
    val lineEnd = text.indexOf('\n', pos).let { if (it == -1) text.length else it }
    return text.substring(lineStart, lineEnd)
  }
}
