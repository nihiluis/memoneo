package expo.modules.markdowneditor

import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Typeface
import android.text.Layout
import android.text.Spannable
import android.text.Spanned
import android.text.style.AbsoluteSizeSpan
import android.text.style.BackgroundColorSpan
import android.text.style.ForegroundColorSpan
import android.text.style.LeadingMarginSpan
import android.text.style.LineHeightSpan
import android.text.style.ReplacementSpan
import android.text.style.StrikethroughSpan
import android.text.style.StyleSpan
import android.text.style.TypefaceSpan
import android.util.DisplayMetrics
import android.util.TypedValue
import kotlin.math.roundToInt

// Every span we add implements this, so reformatting touches only our own spans
// and leaves the keyboard's composing, suggestion and spell-check spans alone.
// Spans with equal keys look the same, so an existing span is kept instead of
// being replaced by an equal one.
interface MarkdownSpan {
  val key: Any
}

private class BoldSpan : StyleSpan(Typeface.BOLD), MarkdownSpan {
  override val key: Any get() = "bold"
}

private class ItalicSpan : StyleSpan(Typeface.ITALIC), MarkdownSpan {
  override val key: Any get() = "italic"
}

private class StrikeSpan : StrikethroughSpan(), MarkdownSpan {
  override val key: Any get() = "strike"
}

private class MonospaceSpan : TypefaceSpan("monospace"), MarkdownSpan {
  override val key: Any get() = "monospace"
}

private class SizeSpan(px: Int) : AbsoluteSizeSpan(px), MarkdownSpan {
  override val key: Any = "size" to px
}

private class ColorSpan(color: Int) : ForegroundColorSpan(color), MarkdownSpan {
  override val key: Any = "color" to color
}

private class BackgroundSpan(color: Int) : BackgroundColorSpan(color), MarkdownSpan {
  override val key: Any = "background" to color
}

// Hides markdown markers: zero width, nothing drawn. The characters stay in
// the text, so the stored markdown never changes.
private class HiddenSpan : ReplacementSpan(), MarkdownSpan {
  override val key: Any get() = "hidden"

  override fun getSize(paint: Paint, text: CharSequence, start: Int, end: Int, fm: Paint.FontMetricsInt?): Int {
    // Keep the line's height when a line is made of hidden markers only.
    if (fm != null) paint.getFontMetricsInt(fm)
    return 0
  }

  override fun draw(
    canvas: Canvas,
    text: CharSequence,
    start: Int,
    end: Int,
    x: Float,
    top: Int,
    y: Int,
    bottom: Int,
    paint: Paint,
  ) = Unit
}

// Draws a bar left of a quote, in place of its hidden `>`.
private class QuoteBarSpan(
  private val color: Int,
  private val barWidth: Int,
  private val gap: Int,
) : LeadingMarginSpan, MarkdownSpan {
  override val key: Any = Triple(color, barWidth, gap)

  override fun getLeadingMargin(first: Boolean): Int = barWidth + gap

  override fun drawLeadingMargin(
    canvas: Canvas,
    paint: Paint,
    x: Int,
    dir: Int,
    top: Int,
    baseline: Int,
    bottom: Int,
    text: CharSequence,
    start: Int,
    end: Int,
    first: Boolean,
    layout: Layout?,
  ) {
    val previousStyle = paint.style
    val previousColor = paint.color
    paint.style = Paint.Style.FILL
    paint.color = color
    canvas.drawRect(x.toFloat(), top.toFloat(), (x + dir * barWidth).toFloat(), bottom.toFloat(), paint)
    paint.style = previousStyle
    paint.color = previousColor
  }
}

// React Native gives the whole input a fixed line height, which would clip
// larger heading text. Registered after RN's span, this one wins for the line.
private class HeadingLineHeightSpan(private val heightPx: Int) : LineHeightSpan, MarkdownSpan {
  override val key: Any = "lineHeight" to heightPx

  override fun chooseHeight(
    text: CharSequence,
    start: Int,
    end: Int,
    spanstartv: Int,
    lineHeight: Int,
    fm: Paint.FontMetricsInt,
  ) {
    val descent = (heightPx * 0.25f).roundToInt()
    fm.descent = descent
    fm.bottom = descent
    fm.ascent = descent - heightPx
    fm.top = fm.ascent
  }
}

data class MarkdownStyle(
  // Font sizes in sp for heading levels 1-6.
  val headingFontSizes: List<Float> = listOf(26f, 22f, 19f, 17f, 16f, 16f),
  val syntaxColor: Int = Color.parseColor("#71717a"),
  val linkColor: Int = Color.parseColor("#60a5fa"),
  val codeBackgroundColor: Int = Color.parseColor("#27272a"),
  val blockquoteColor: Int = Color.parseColor("#a1a1aa"),
)

private data class Placement(val key: Any, val start: Int, val end: Int)

class MarkdownFormatter(private val metrics: DisplayMetrics) {
  private val wanted = mutableListOf<Pair<MarkdownSpan, Placement>>()

  // Every span change makes the text view lay its text out again, which is
  // slow, so only spans that differ from what is already there are changed.
  // Existing spans move with edits, so typing mostly changes nothing.
  fun format(text: Spannable, ranges: List<MarkdownRange>, hidden: List<MarkdownMarker>, style: MarkdownStyle) {
    wanted.clear()
    for (range in ranges) {
      if (range.end > text.length) continue
      apply(text, range, style)
    }
    for (marker in hidden) {
      if (marker.end > text.length) continue
      set(HiddenSpan(), marker.start, marker.end)
    }

    val existing = HashMap<Placement, MutableList<MarkdownSpan>>()
    for (span in text.getSpans(0, text.length, MarkdownSpan::class.java)) {
      val placement = Placement(span.key, text.getSpanStart(span), text.getSpanEnd(span))
      existing.getOrPut(placement) { mutableListOf() }.add(span)
    }
    val missing = wanted.filter { (_, placement) -> existing[placement]?.removeLastOrNull() == null }
    for (spans in existing.values) spans.forEach(text::removeSpan)
    for ((span, placement) in missing) {
      text.setSpan(span, placement.start, placement.end, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
    }
  }

  private fun apply(text: Spannable, range: MarkdownRange, style: MarkdownStyle) {
    val start = range.start
    val end = range.end
    when (range.type) {
      MarkdownType.HEADING -> {
        val sizePx = sp(style.headingFontSizes.getOrElse(range.level - 1) { style.headingFontSizes.last() })
        set(BoldSpan(), start, end)
        set(SizeSpan(sizePx), start, end)
        val lineStart = text.lastIndexOf('\n', start - 1) + 1
        set(HeadingLineHeightSpan((sizePx * 1.4f).roundToInt()), lineStart, end)
      }
      MarkdownType.BOLD -> set(BoldSpan(), start, end)
      MarkdownType.ITALIC -> set(ItalicSpan(), start, end)
      MarkdownType.STRIKETHROUGH -> set(StrikeSpan(), start, end)
      MarkdownType.CODE, MarkdownType.CODE_BLOCK -> {
        set(MonospaceSpan(), start, end)
        set(BackgroundSpan(style.codeBackgroundColor), start, end)
      }
      MarkdownType.CODE_FENCE -> {
        set(MonospaceSpan(), start, end)
        set(ColorSpan(style.syntaxColor), start, end)
      }
      MarkdownType.BLOCKQUOTE -> {
        set(ColorSpan(style.blockquoteColor), start, end)
        val lineStart = text.lastIndexOf('\n', start - 1) + 1
        val bar = QuoteBarSpan(style.syntaxColor, dp(3f), dp(10f))
        set(bar, lineStart, if (end < text.length) end + 1 else end)
      }
      MarkdownType.LINK -> set(ColorSpan(style.linkColor), start, end)
      MarkdownType.SYNTAX -> set(ColorSpan(style.syntaxColor), start, end)
    }
  }

  private fun set(span: MarkdownSpan, start: Int, end: Int) {
    wanted.add(span to Placement(span.key, start, end))
  }

  private fun dp(value: Float): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, metrics).roundToInt()

  private fun sp(value: Float): Int =
    TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_SP, value, metrics).roundToInt()
}
