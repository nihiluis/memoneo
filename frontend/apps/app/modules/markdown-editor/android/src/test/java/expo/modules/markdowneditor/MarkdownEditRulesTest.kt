package expo.modules.markdowneditor

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

// Replays fixtures/editing.json the way MarkdownDecoratorView sees a keyboard:
// each action is a raw edit of the text, followed by the edit rules, then the
// selection check (dormant markers, cursor clamping). In the fixtures `‸` is
// the cursor and `«…»` the selection; `end` moves the cursor to the end.
class MarkdownEditRulesTest {
  private class Editor(var text: String, var start: Int, var end: Int) {
    var pending: PendingFormat? = null
    private var dormant: List<MarkdownMarker> = emptyList()
    private var index = index()

    init {
      checkSelection()
    }

    fun act(action: String) {
      when {
        action == "backspace" -> backspace()
        action == "enter" -> type("\n")
        action == "heading" -> applyResult(MarkdownLineRules.cycleHeading(text, start, end))
        action == "blockquote" -> applyResult(MarkdownLineRules.toggleBlockquote(text, start, end))
        MarkdownType.entries.any { it.id == action } ->
          applyResult(MarkdownEditRules.toggle(text, index, start, end, MarkdownType.entries.first { it.id == action }, pending))
        action == "end" -> {
          start = text.length
          end = text.length
          checkSelection()
        }
        action.startsWith("type:") -> action.removePrefix("type:").forEach { type(it.toString()) }
        else -> error("unknown action $action")
      }
    }

    private fun backspace() {
      if (start != end) return edit(start, end, "")
      if (start == 0) return
      var from = start - 1
      if (from > 0 && text[from].isLowSurrogate() && text[from - 1].isHighSurrogate()) from--
      edit(from, start, "")
    }

    private fun type(inserted: String) = edit(start, end, inserted)

    private fun edit(from: Int, to: Int, inserted: String) {
      val removed = text.substring(from, to)
      text = text.substring(0, from) + inserted + text.substring(to)
      val wrapAt = pending
      pending = null
      val result = MarkdownEditRules.onEdit(text, from, removed, inserted.length, index, wrapAt, dormant)
      val cursor = if (result == null) from + inserted.length else apply(result.ops).let { result.selectionStart }
      dormant = result?.dormant ?: emptyList()
      start = cursor
      end = cursor
      index = index()
      checkSelection()
    }

    private fun applyResult(result: EditResult) {
      apply(result.ops)
      pending = result.pending
      start = result.selectionStart
      end = result.selectionEnd
      index = index()
    }

    private fun apply(ops: List<TextOp>) {
      for (op in ops) text = text.substring(0, op.start) + op.text + text.substring(op.end)
    }

    private fun checkSelection() {
      if (dormant.isNotEmpty() && (start != end || start != MarkdownEditRules.dormantGap(dormant))) {
        val (cleaned, positions) = MarkdownEditRules.removeDormant(text, dormant, start, end)
        text = cleaned
        start = positions[0]
        end = positions[1]
        dormant = emptyList()
        index = index()
      }
      val (s, e) = MarkdownSelection.clamp(index, start, end)
      start = s
      end = e
    }

    private fun index() = MarkerIndex.of(MarkdownParser.parseDocument(text).markers, dormant)

    fun render(): String =
      if (start == end) {
        text.substring(0, start) + "‸" + text.substring(start)
      } else {
        text.substring(0, start) + "«" + text.substring(start, end) + "»" + text.substring(end)
      }

    companion object {
      fun from(notation: String): Editor {
        val cursor = notation.indexOf('‸')
        if (cursor >= 0) return Editor(notation.replace("‸", ""), cursor, cursor)
        val start = notation.indexOf('«')
        val end = notation.indexOf('»') - 1
        require(start >= 0 && end >= start) { "no cursor in $notation" }
        return Editor(notation.replace("«", "").replace("»", ""), start, end)
      }
    }
  }

  @Test
  fun matchesSharedFixtures() {
    // Gradle runs unit tests from the module's android/ directory.
    val fixtures = JSONArray(File("../fixtures/editing.json").readText())
    val failures = mutableListOf<String>()
    for (i in 0 until fixtures.length()) {
      val fixture = fixtures.getJSONObject(i)
      val editor = Editor.from(fixture.getString("text"))
      val actions = fixture.getJSONArray("actions")
      for (j in 0 until actions.length()) editor.act(actions.getString(j))
      val expected = fixture.getString("expected")
      val actual = editor.render()
      if (actual != expected) failures.add("${fixture.getString("name")}: expected <$expected> but was <$actual>")
    }
    assertEquals(failures.joinToString("\n"), 0, failures.size)
  }

  @Test
  fun parserReportsHiddenMarkers() {
    val parsed = MarkdownParser.parseDocument("# a **b** [c](u)\n#\n> ")
    val markers = parsed.markers.map { Triple(it.start, it.end, it.role) }
    assertEquals(
      listOf(
        Triple(0, 2, MarkerRole.LINE),
        Triple(4, 6, MarkerRole.OPEN),
        Triple(7, 9, MarkerRole.CLOSE),
        Triple(10, 11, MarkerRole.OPEN),
        Triple(12, 16, MarkerRole.CLOSE),
      ),
      markers,
    )
  }
}
