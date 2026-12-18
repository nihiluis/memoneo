package expo.modules.markdowneditor

import android.content.Context
import android.text.Editable
import android.text.Selection
import android.text.SpanWatcher
import android.text.Spannable
import android.text.Spanned
import android.text.TextWatcher
import android.view.View
import android.widget.EditText
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView

// Wraps a React Native TextInput and renders its markdown in place: styled,
// with the markers hidden. Typing, selection and onChangeText stay React
// Native's. The text is always the user's markdown; MarkdownEditRules only
// corrects edits that touched hidden markers and keeps the cursor out of them.
class MarkdownDecoratorView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onFormatsChange by EventDispatcher()

  private val formatter = MarkdownFormatter(context.resources.displayMetrics)
  private var style = MarkdownStyle()
  private var editText: EditText? = null
  private var index = MarkerIndex(emptyList())
  // Markers whose content was deleted (EditResult.dormant). Valid until the
  // next edit or until the cursor leaves them.
  private var dormant: List<MarkdownMarker> = emptyList()

  // The edit in progress, captured before the text changes.
  private var editStart = 0
  private var editRemoved: String? = null
  private var editInsertedLength = 0
  // Set while this view changes the text itself, so its own edits aren't corrected.
  private var applying = false
  // An edit was announced and not handled yet. Some keyboards and React Native
  // report one edit to listeners more than once; each edit is handled once.
  private var changePending = false

  // Formats for the next typed text (toolbar formatting without a selection).
  private var pending: PendingFormat? = null
  // Cursor to place once the keyboard has finished its edit. Dropped when the
  // keyboard edits again first: its later edits already account for the text.
  private var pendingCursor: Int? = null
  private var selectionCheckPosted = false
  private var formats: Map<String, Any>? = null

  private val watcher = object : TextWatcher {
    override fun beforeTextChanged(s: CharSequence, start: Int, count: Int, after: Int) {
      if (applying) return
      editStart = start
      editRemoved = s.subSequence(start, start + count).toString()
      editInsertedLength = after
      pendingCursor = null
      changePending = true
    }

    override fun onTextChanged(s: CharSequence, start: Int, before: Int, count: Int) = Unit

    override fun afterTextChanged(s: Editable) {
      if (applying || !changePending) return
      changePending = false
      // React Native resets the text to what it already is after JavaScript
      // has seen a change. The spans survive that, so there is nothing to do.
      if (editStart == 0 && editRemoved?.contentEquals(s) == true) {
        editRemoved = null
        return
      }
      correctEdit(s)
      format(s)
    }
  }

  // Selection changes arrive as span changes. The check runs after the current
  // edit or gesture, once the keyboard has set its own selection.
  private val selectionWatcher = object : SpanWatcher {
    override fun onSpanAdded(text: Spannable, what: Any, start: Int, end: Int) = onSpan(what)
    override fun onSpanRemoved(text: Spannable, what: Any, start: Int, end: Int) = Unit
    override fun onSpanChanged(text: Spannable, what: Any, ostart: Int, oend: Int, nstart: Int, nend: Int) =
      onSpan(what)

    private fun onSpan(what: Any) {
      if (what === Selection.SELECTION_START || what === Selection.SELECTION_END) postSelectionCheck()
    }
  }

  private val selectionCheck = Runnable {
    selectionCheckPosted = false
    checkSelection()
  }

  override fun onViewAdded(child: View) {
    super.onViewAdded(child)
    if (child is EditText) {
      editText?.removeTextChangedListener(watcher)
      editText = child
      // React Native keeps duplicate listeners; never add this one twice.
      child.removeTextChangedListener(watcher)
      child.addTextChangedListener(watcher)
      format(child.text)
    }
  }

  override fun onViewRemoved(child: View) {
    super.onViewRemoved(child)
    if (child === editText) {
      child.removeTextChangedListener(watcher)
      child.text.removeSpan(selectionWatcher)
      removeCallbacks(selectionCheck)
      editText = null
    }
  }

  // React Native positions the TextInput; LinearLayout must not re-lay it out.
  override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) = Unit

  fun setMarkdownStyle(style: MarkdownStyle) {
    this.style = style
    editText?.let { format(it.text) }
  }

  // `format` is a MarkdownType id: bold, italic, strikethrough, heading or blockquote.
  fun toggleFormat(format: String) {
    val text = editText?.text ?: return
    val start = Selection.getSelectionStart(text)
    val end = Selection.getSelectionEnd(text)
    if (start < 0) return
    val s = minOf(start, end)
    val e = maxOf(start, end)
    val result = when (val type = MarkdownType.entries.firstOrNull { it.id == format }) {
      MarkdownType.HEADING -> MarkdownLineRules.cycleHeading(text.toString(), s, e)
      MarkdownType.BLOCKQUOTE -> MarkdownLineRules.toggleBlockquote(text.toString(), s, e)
      in MarkdownEditRules.inlineTypes -> MarkdownEditRules.toggle(text.toString(), index, s, e, type!!, pending)
      else -> return
    }
    pending = result.pending
    if (result.ops.isNotEmpty()) {
      apply(text, result.ops)
      format(text)
    }
    pendingCursor = null
    Selection.setSelection(text, result.selectionStart, result.selectionEnd)
    emitFormats(text)
  }

  // Replaces the selection like a paste: it goes through the same edit rules
  // as typing and reaches JavaScript as onChangeText.
  fun insertText(value: String) {
    val text = editText?.text ?: return
    val start = Selection.getSelectionStart(text)
    val end = Selection.getSelectionEnd(text)
    val s = if (start < 0) text.length else minOf(start, end)
    val e = if (start < 0) text.length else maxOf(start, end)
    pending = null
    text.replace(s, e, value)
  }

  private fun correctEdit(text: Editable) {
    val removed = editRemoved ?: return
    editRemoved = null
    val start = editStart
    val insertedLength = editInsertedLength
    val wrapAt = pending
    pending = null
    // React Native replaces the whole text when it resets it from JavaScript
    // or its own state. That isn't typing, so it is never corrected.
    if (start == 0 && removed.isNotEmpty() && insertedLength == text.length) return
    if (start + insertedLength > text.length) return

    val previousDormant = dormant
    dormant = emptyList()
    val result = MarkdownEditRules.onEdit(
      text.toString(),
      start,
      removed,
      insertedLength,
      index,
      wrapAt,
      previousDormant,
    ) ?: return
    apply(text, result.ops)
    dormant = result.dormant
    Selection.setSelection(text, result.selectionStart)
    // The keyboard may still set its own cursor after this callback.
    pendingCursor = result.selectionStart
    postSelectionCheck()
  }

  private fun apply(text: Editable, ops: List<TextOp>) {
    applying = true
    try {
      for (op in ops) text.replace(op.start, op.end, op.text)
    } finally {
      applying = false
    }
  }

  private fun format(text: Editable) {
    val parsed = MarkdownParser.parseDocument(text.toString())
    if (dormant.any { it.end > text.length }) dormant = emptyList()
    index = MarkerIndex.of(parsed.markers, dormant)
    formatter.format(text, parsed.ranges, index.markers, style)
    // setText gives the EditText a new Editable; watch whichever is current.
    if (text.getSpanStart(selectionWatcher) < 0) {
      text.setSpan(selectionWatcher, 0, text.length, Spanned.SPAN_INCLUSIVE_INCLUSIVE)
    }
    postSelectionCheck()
  }

  private fun postSelectionCheck() {
    if (selectionCheckPosted) return
    selectionCheckPosted = true
    post(selectionCheck)
  }

  private fun checkSelection() {
    val text = editText?.text ?: return
    val start = Selection.getSelectionStart(text)
    val end = Selection.getSelectionEnd(text)
    if (start < 0 || end < 0) return

    if (dormant.isNotEmpty() && (start != end || start != MarkdownEditRules.dormantGap(dormant))) {
      // The cursor left the emptied formatting; nothing is left for its markers to format.
      val (cleaned, positions) = MarkdownEditRules.removeDormant(text.toString(), dormant, start, end)
      dormant = emptyList()
      MarkdownEditRules.diff(text.toString(), cleaned)?.let { apply(text, listOf(it)) }
      format(text)
      Selection.setSelection(text, positions[0], positions[1])
      return
    }

    val wanted = pendingCursor?.coerceIn(0, text.length)
    pendingCursor = null
    val (nextStart, nextEnd) = if (wanted != null) {
      MarkdownSelection.clamp(index, wanted, wanted)
    } else {
      MarkdownSelection.clamp(index, minOf(start, end), maxOf(start, end))
    }
    if (nextStart != minOf(start, end) || nextEnd != maxOf(start, end)) {
      Selection.setSelection(text, nextStart, nextEnd)
    }
    if (pending != null && (nextStart != nextEnd || nextStart != pending?.position)) pending = null
    emitFormats(text)
  }

  private fun emitFormats(text: Spannable) {
    val start = Selection.getSelectionStart(text)
    val end = Selection.getSelectionEnd(text)
    if (start < 0) return
    val s = minOf(start, end)
    val e = maxOf(start, end)
    val pendingTypes = pending?.takeIf { start == end && start == it.position }?.types.orEmpty()
    fun active(type: MarkdownType) = type in pendingTypes || MarkdownEditRules.isActive(index, type, s, e)
    val next = mapOf(
      "bold" to active(MarkdownType.BOLD),
      "italic" to active(MarkdownType.ITALIC),
      "strikethrough" to active(MarkdownType.STRIKETHROUGH),
      "heading" to MarkdownLineRules.headingLevel(text.toString(), s),
      "blockquote" to MarkdownLineRules.isBlockquote(text.toString(), s),
    )
    if (next == formats) return
    formats = next
    onFormatsChange(next)
  }
}
