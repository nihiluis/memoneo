package expo.modules.markdowneditor

import org.json.JSONArray
import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class MarkdownParserTest {
  private val order = compareBy<MarkdownRange>({ it.start }, { it.type.id }, { it.length })

  @Test
  fun matchesSharedFixtures() {
    // Gradle runs unit tests from the module's android/ directory.
    val fixtures = JSONArray(File("../fixtures/parser.json").readText())
    for (i in 0 until fixtures.length()) {
      val fixture = fixtures.getJSONObject(i)
      val expectedJson = fixture.getJSONArray("ranges")
      val expected = (0 until expectedJson.length()).map { j ->
        val range = expectedJson.getJSONObject(j)
        MarkdownRange(
          MarkdownType.entries.first { it.id == range.getString("type") },
          range.getInt("start"),
          range.getInt("length"),
          range.optInt("level", 0),
        )
      }
      val actual = MarkdownParser.parse(fixture.getString("input"))
      assertEquals(fixture.getString("name"), expected.sortedWith(order), actual.sortedWith(order))
    }
  }
}
