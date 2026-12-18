package expo.modules.markdowneditor

import android.graphics.Color
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record

class MarkdownStyleRecord : Record {
  @Field val headingFontSizes: List<Double>? = null
  @Field val syntaxColor: String? = null
  @Field val linkColor: String? = null
  @Field val codeBackgroundColor: String? = null
  @Field val blockquoteColor: String? = null

  fun toStyle(): MarkdownStyle {
    val defaults = MarkdownStyle()
    return MarkdownStyle(
      headingFontSizes = headingFontSizes?.takeIf { it.isNotEmpty() }?.map { it.toFloat() }
        ?: defaults.headingFontSizes,
      syntaxColor = color(syntaxColor, defaults.syntaxColor),
      linkColor = color(linkColor, defaults.linkColor),
      codeBackgroundColor = color(codeBackgroundColor, defaults.codeBackgroundColor),
      blockquoteColor = color(blockquoteColor, defaults.blockquoteColor),
    )
  }

  private fun color(value: String?, fallback: Int): Int =
    value?.let { runCatching { Color.parseColor(it) }.getOrNull() } ?: fallback
}

class MarkdownEditorModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MarkdownEditor")

    View(MarkdownDecoratorView::class) {
      Events("onFormatsChange")

      AsyncFunction("toggleFormat") { view: MarkdownDecoratorView, format: String ->
        view.toggleFormat(format)
      }.runOnQueue(Queues.MAIN)

      AsyncFunction("insertText") { view: MarkdownDecoratorView, text: String ->
        view.insertText(text)
      }.runOnQueue(Queues.MAIN)

      Prop("markdownStyle") { view: MarkdownDecoratorView, style: MarkdownStyleRecord ->
        view.setMarkdownStyle(style.toStyle())
      }
    }
  }
}
