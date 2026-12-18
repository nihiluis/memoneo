package expo.modules.markdowneditor

// WYSIWYG editing over markdown whose markers are hidden. The text always stays
// the markdown the user wrote; these rules only decide where the cursor may rest
// and how an edit that touched hidden markers is corrected. Everything here is
// pure and works on strings, so the rules are unit tested and portable.
// Shared cases for every platform live in fixtures/editing.json.

// Replaces [start, end) with text. A list of ops is applied in order, and each
// op's offsets refer to the text after the ops before it.
data class TextOp(val start: Int, val end: Int, val text: String)

// Inline formats to wrap the next typed text in, from the toolbar without a selection.
data class PendingFormat(val position: Int, val types: List<MarkdownType>)

data class EditResult(
  val ops: List<TextOp>,
  val selectionStart: Int,
  val selectionEnd: Int = selectionStart,
  val pending: PendingFormat? = null,
  // Markers whose content was deleted, in the text after the ops. They stay
  // hidden while the cursor sits where the content was, so typing there keeps
  // the formatting; see MarkdownEditRules.dormantGap.
  val dormant: List<MarkdownMarker> = emptyList(),
)

// What an edit rule turns the old text into.
private data class Outcome(
  val text: String,
  val cursor: Int,
  val dormant: List<MarkdownMarker> = emptyList(),
)

class MarkerIndex(val markers: List<MarkdownMarker>) {
  companion object {
    private const val DORMANT_PAIRS = 1 shl 24

    // Parsed markers plus dormant ones. Dormant pairs get ids apart from the
    // parser's, and parsed markers overlapping them are left out.
    fun of(parsed: List<MarkdownMarker>, dormant: List<MarkdownMarker>): MarkerIndex {
      if (dormant.isEmpty()) return MarkerIndex(parsed)
      fun overlaps(marker: MarkdownMarker) = dormant.any { it.start < marker.end && marker.start < it.end }
      val dropped = parsed.filter(::overlaps).map { it.pair }.filter { it >= 0 }.toSet()
      val kept = parsed.filter { !overlaps(it) && it.pair !in dropped }
      val renamed = dormant.map { if (it.pair >= 0) it.copy(pair = it.pair + DORMANT_PAIRS) else it }
      return MarkerIndex((kept + renamed).sortedBy { it.start })
    }
  }

  private val partners = HashMap<MarkdownMarker, MarkdownMarker>()

  init {
    val open = HashMap<Int, MarkdownMarker>()
    for (marker in markers) {
      if (marker.pair < 0) continue
      val other = open.remove(marker.pair)
      if (other == null) {
        open[marker.pair] = marker
      } else {
        partners[marker] = other
        partners[other] = marker
      }
    }
  }

  fun partner(marker: MarkdownMarker): MarkdownMarker? = partners[marker]

  // The marker with start < pos < end: pos is strictly inside it.
  fun containing(pos: Int): MarkdownMarker? =
    lastStartingBefore(pos)?.takeIf { it.end > pos }

  fun startingAt(pos: Int): MarkdownMarker? =
    lastStartingBefore(pos + 1)?.takeIf { it.start == pos }

  fun endingAt(pos: Int): MarkdownMarker? =
    lastStartingBefore(pos)?.takeIf { it.end == pos }

  fun overlapping(start: Int, end: Int): List<MarkdownMarker> {
    var i = lastIndexStartingBefore(start + 1).coerceAtLeast(0)
    if (i < markers.size && markers[i].end <= start) i++
    val result = mutableListOf<MarkdownMarker>()
    while (i < markers.size && markers[i].start < end) {
      if (markers[i].end > start) result.add(markers[i])
      i++
    }
    return result
  }

  // The pair of the given type whose content contains [start, end], edges included.
  fun enclosingPair(type: MarkdownType, start: Int, end: Int): Pair<MarkdownMarker, MarkdownMarker>? {
    for (open in markers) {
      if (open.start >= start) break
      if (open.role != MarkerRole.OPEN || open.type != type || open.end > start) continue
      val close = partner(open) ?: continue
      if (close.start >= end) return open to close
    }
    return null
  }

  private fun lastStartingBefore(pos: Int): MarkdownMarker? =
    lastIndexStartingBefore(pos).takeIf { it >= 0 }?.let { markers[it] }

  private fun lastIndexStartingBefore(pos: Int): Int {
    var low = 0
    var high = markers.size - 1
    var found = -1
    while (low <= high) {
      val mid = (low + high) ushr 1
      if (markers[mid].start < pos) {
        found = mid
        low = mid + 1
      } else {
        high = mid - 1
      }
    }
    return found
  }
}

object MarkdownSelection {
  // Moves a cursor out of hidden markers. Inside a closing marker it moves to
  // the marker's start and elsewhere to the end, so typing continues the
  // formatting the cursor visually sits in. The start of a line marker is
  // invalid too: text typed there would end the heading or quote.
  fun clampCursor(index: MarkerIndex, pos: Int): Int {
    val inside = index.containing(pos)
    var p = pos
    if (inside?.role == MarkerRole.CLOSE) {
      p = inside.start
      while (true) p = index.endingAt(p)?.takeIf { it.role == MarkerRole.CLOSE }?.start ?: break
      return p
    }
    if (inside != null) {
      p = inside.end
    } else if (index.startingAt(p)?.role == MarkerRole.LINE) {
      p = index.startingAt(p)!!.end
    } else {
      return p
    }
    while (true) p = index.startingAt(p)?.takeIf { it.role != MarkerRole.CLOSE }?.end ?: break
    return p
  }

  // A range selection grows to cover the markers its ends are inside of.
  fun clamp(index: MarkerIndex, start: Int, end: Int): Pair<Int, Int> {
    if (start == end) return clampCursor(index, start).let { it to it }
    val line = index.startingAt(start)?.takeIf { it.role == MarkerRole.LINE }
    val s = line?.end ?: index.containing(start)?.start ?: start
    val e = index.containing(end)?.end ?: end
    return s to maxOf(s, e)
  }
}

object MarkdownEditRules {
  // Markers the toolbar writes for each inline format.
  private val INLINE_MARKERS = mapOf(
    MarkdownType.BOLD to "**",
    MarkdownType.ITALIC to "*",
    MarkdownType.STRIKETHROUGH to "~~",
  )

  val inlineTypes: Set<MarkdownType> get() = INLINE_MARKERS.keys

  // Called after the text changed: [start, start + removed.length) of the old
  // text was replaced by [start, start + insertedLength) of `text`. `index`
  // describes the old text, including `dormant`, the dormant markers left by
  // the previous edit. Returns ops on `text`, or null to keep the edit. The
  // result's dormant markers replace the old ones; with no result there are none.
  fun onEdit(
    text: String,
    editStart: Int,
    editRemoved: String,
    editInsertedLength: Int,
    index: MarkerIndex,
    pending: PendingFormat?,
    dormant: List<MarkdownMarker> = emptyList(),
  ): EditResult? {
    // Keyboards often replace a whole word to change one letter of it; only
    // the part that actually changed counts.
    var prefix = 0
    while (
      prefix < editRemoved.length && prefix < editInsertedLength &&
      editRemoved[prefix] == text[editStart + prefix]
    ) prefix++
    var suffix = 0
    while (
      suffix < editRemoved.length - prefix && suffix < editInsertedLength - prefix &&
      editRemoved[editRemoved.length - 1 - suffix] == text[editStart + editInsertedLength - 1 - suffix]
    ) suffix++
    val start = editStart + prefix
    val removed = editRemoved.substring(prefix, editRemoved.length - suffix)
    val insertedLength = editInsertedLength - prefix - suffix
    if (removed.isEmpty() && insertedLength == 0) return null
    // Typing text where dormant markers wait makes them real formatting again;
    // any other edit, Enter or a space included, happens as if they were gone.
    val typedIntoGap = removed.isEmpty() && start == dormantGap(dormant) &&
      text.substring(start, start + insertedLength).let { it.isNotBlank() && '\n' !in it }
    if (dormant.isNotEmpty() && !typedIntoGap) {
      return withoutDormant(text, start, removed, insertedLength, dormant)
    }

    val insertedEnd = start + insertedLength
    val inserted = text.substring(start, insertedEnd)
    if (removed.isEmpty() && inserted.isNotEmpty() && pending != null && pending.position == start && '\n' !in inserted) {
      val open = pending.types.joinToString("") { INLINE_MARKERS.getValue(it) }
      val close = pending.types.reversed().joinToString("") { INLINE_MARKERS.getValue(it) }
      // Inserted one after the other so the keyboard's composing text stays intact.
      return EditResult(
        listOf(TextOp(insertedEnd, insertedEnd, close), TextOp(start, start, open)),
        insertedEnd + open.length,
      )
    }

    val removedEnd = start + removed.length
    val touchesMarkers = if (removed.isEmpty()) {
      index.containing(start) != null || inserted == "\n"
    } else {
      index.overlapping((start - 1).coerceAtLeast(0), removedEnd + 1).isNotEmpty()
    }
    if (!touchesMarkers) return null

    val old = text.substring(0, start) + removed + text.substring(insertedEnd)
    val outcome = when {
      removed.isEmpty() -> insertion(old, start, inserted, index)
      inserted.isEmpty() -> deletion(old, start, removedEnd, index)
      else -> replacement(old, start, removedEnd, inserted, index)
    } ?: return null
    return EditResult(listOfNotNull(diff(text, outcome.text)), outcome.cursor, dormant = outcome.dormant)
  }

  // Removes dormant markers, e.g. when the cursor left them. Returns the text
  // and where `positions` end up in it.
  fun removeDormant(text: String, dormant: List<MarkdownMarker>, vararg positions: Int): Pair<String, List<Int>> {
    val result = StringBuilder(text.length)
    var last = 0
    for (marker in dormant) {
      result.append(text, last, marker.start)
      last = marker.end
    }
    result.append(text, last, text.length)
    return result.toString() to positions.map { mapPast(dormant, it) }
  }

  fun applyOps(text: String, ops: List<TextOp>): String =
    ops.fold(text) { current, op -> current.substring(0, op.start) + op.text + current.substring(op.end) }

  // A position in text without the removed ranges, which are sorted.
  private fun mapPast(removed: List<MarkdownMarker>, pos: Int): Int =
    pos - removed.sumOf { if (it.start < pos) minOf(it.end, pos) - it.start else 0 }

  private fun withoutDormant(
    text: String,
    start: Int,
    removed: String,
    insertedLength: Int,
    dormant: List<MarkdownMarker>,
  ): EditResult {
    val old = text.substring(0, start) + removed + text.substring(start + insertedLength)
    val inserted = text.substring(start, start + insertedLength)
    val (base, bounds) = removeDormant(old, dormant, start, start + removed.length)
    var from = bounds[0]
    val to = bounds[1]
    if (removed.isNotEmpty() && inserted.isEmpty() && from == to) {
      // The deletion only reached dormant markers: it deletes what is before them instead.
      if (from == 0) return EditResult(listOfNotNull(diff(text, base)), 0)
      from--
      if (from > 0 && base[from].isLowSurrogate() && base[from - 1].isHighSurrogate()) from--
    }
    val edited = base.substring(0, from) + inserted + base.substring(to)
    val index = MarkerIndex(MarkdownParser.parseDocument(base).markers)
    val result = onEdit(edited, from, base.substring(from, to), inserted.length, index, null)
    val final = result?.let { applyOps(edited, it.ops) } ?: edited
    return EditResult(
      listOfNotNull(diff(text, final)),
      result?.selectionStart ?: (from + inserted.length),
      dormant = result?.dormant ?: emptyList(),
    )
  }

  // Where the cursor must stay for dormant markers to be kept: between an
  // emptied pair, or after an emptied line marker. Anywhere else they are
  // removed, since nothing is left for them to format.
  fun dormantGap(dormant: List<MarkdownMarker>): Int? =
    dormant.filter { it.role != MarkerRole.CLOSE }.maxOfOrNull { it.end }

  // Toggles an inline format (bold, italic, strikethrough) on the selection;
  // without one, on the next typed text.
  fun toggle(
    text: String,
    index: MarkerIndex,
    start: Int,
    end: Int,
    type: MarkdownType,
    pending: PendingFormat?,
  ): EditResult {
    val marker = INLINE_MARKERS.getValue(type)
    val pair = index.enclosingPair(type, start, end)
    if (pair != null) {
      val (open, close) = pair
      val openText = text.substring(open.start, open.end)
      val closeText = text.substring(close.start, close.end)
      // Other formats' markers may sit between the pair and the selection, as in `***b***`.
      val atOpen = atOpenEdge(index, open, start)
      val atClose = atCloseEdge(index, close, end)
      if (start == end) {
        return when {
          // At an edge: step out of the formatted text without changing it.
          atClose -> EditResult(emptyList(), close.end)
          atOpen -> EditResult(emptyList(), open.start)
          else -> EditResult(
            listOf(TextOp(close.start, close.end, ""), TextOp(open.start, open.end, "")),
            start - openText.length,
          )
        }
      }
      // Unformat the selection: end the formatting before it and reopen it after.
      val ops = listOf(
        if (atClose) TextOp(close.start, close.end, "") else TextOp(end, end, openText),
        if (atOpen) TextOp(open.start, open.end, "") else TextOp(start, start, closeText),
      )
      val shift = if (atOpen) -openText.length else closeText.length
      return EditResult(ops, start + shift, end + shift)
    }

    if (start == end) {
      val types = pending?.takeIf { it.position == start }?.types.orEmpty()
      val next = if (type in types) types - type else types + type
      return EditResult(emptyList(), start, end, pending = next.takeIf { it.isNotEmpty() }?.let { PendingFormat(start, it) })
    }

    // Format the selection, leaving surrounding whitespace outside the markers.
    var s = start
    var e = end
    while (s < e && text[s].isWhitespace()) s++
    while (e > s && text[e - 1].isWhitespace()) e--
    if (s == e) return EditResult(emptyList(), start, end)

    // Markers of the same format inside the selection would end it early.
    val inner = index.overlapping(s, e).filter { marker ->
      marker.type == type &&
        marker.start >= s && marker.end <= e &&
        index.partner(marker)?.let { it.start >= s && it.end <= e } == true
    }
    val ops = mutableListOf(TextOp(e, e, marker))
    for (nested in inner.reversed()) ops.add(TextOp(nested.start, nested.end, ""))
    ops.add(TextOp(s, s, marker))
    val removedLength = inner.sumOf { it.end - it.start }
    return EditResult(ops, s + marker.length, e + marker.length - removedLength)
  }

  // Only opening markers lie between the open marker and pos.
  private fun atOpenEdge(index: MarkerIndex, open: MarkdownMarker, pos: Int): Boolean {
    var p = pos
    while (p > open.end) p = index.endingAt(p)?.takeIf { it.role == MarkerRole.OPEN }?.start ?: return false
    return p == open.end
  }

  // Only closing markers lie between pos and the close marker.
  private fun atCloseEdge(index: MarkerIndex, close: MarkdownMarker, pos: Int): Boolean {
    var p = pos
    while (p < close.start) p = index.startingAt(p)?.takeIf { it.role == MarkerRole.CLOSE }?.end ?: return false
    return p == close.start
  }

  fun isActive(index: MarkerIndex, type: MarkdownType, start: Int, end: Int): Boolean =
    index.enclosingPair(type, start, end) != null

  private fun insertion(old: String, pos: Int, inserted: String, index: MarkerIndex): Outcome? {
    // Keyboards can insert at any offset; text never goes inside a marker.
    val at = if (index.containing(pos) != null) MarkdownSelection.clampCursor(index, pos) else pos
    if (inserted == "\n") newline(old, at, index)?.let { return it }
    if (at == pos) return null
    return Outcome(old.substring(0, at) + inserted + old.substring(at), at + inserted.length)
  }

  private fun newline(old: String, pos: Int, index: MarkerIndex): Outcome? {
    val lineStart = old.lastIndexOf('\n', pos - 1) + 1
    val lineEnd = old.indexOf('\n', pos).let { if (it == -1) old.length else it }
    val split = index.overlapping(lineStart, lineEnd)
      .filter { it.role == MarkerRole.OPEN && it.end < pos }
      .mapNotNull { open -> index.partner(open)?.takeIf { it.start > pos }?.let { open to it } }

    // Enter inside formatted text: close it at the line end and reopen it on the new line.
    if (split.isNotEmpty()) {
      val closes = split.reversed().joinToString("") { (_, close) -> old.substring(close.start, close.end) }
      val opens = split.joinToString("") { (open, _) -> old.substring(open.start, open.end) }
      val insert = closes + "\n" + opens
      return Outcome(old.substring(0, pos) + insert + old.substring(pos), pos + insert.length)
    }

    var at = pos
    // Enter at the end of formatted text: the new line starts after its markers.
    if (index.startingAt(at)?.role == MarkerRole.CLOSE) {
      while (true) at = index.startingAt(at)?.takeIf { it.role == MarkerRole.CLOSE }?.end ?: break
      return Outcome(old.substring(0, at) + "\n" + old.substring(at), at + 1)
    }
    // Enter at the start of a heading or formatted text: push the line down.
    if (index.endingAt(at)?.role.let { it == MarkerRole.OPEN || it == MarkerRole.LINE }) {
      while (true) {
        at = index.endingAt(at)?.takeIf { it.role != MarkerRole.CLOSE }?.start ?: break
      }
      return Outcome(old.substring(0, at) + "\n" + old.substring(at), pos + 1)
    }
    return null
  }

  private fun deletion(old: String, start: Int, end: Int, index: MarkerIndex): Outcome? {
    val hits = index.overlapping(start, end)
    if (hits.isNotEmpty() && covers(hits, start, end)) return hiddenDeletion(old, start, end, hits, index)

    fun inside(marker: MarkdownMarker) = marker.start >= start && marker.end <= end
    // Markers deleted together with everything they format.
    val gone = hits.filter { marker ->
      inside(marker) && (marker.role == MarkerRole.LINE || index.partner(marker)?.let(::inside) == true)
    }.toSet()

    val removals = mutableListOf<IntRange>()
    var restored = false
    var from = start
    for (marker in hits) {
      if (marker in gone) continue
      // Keep the part of a marker the deletion reached; its pair stays intact.
      val keepStart = maxOf(start, marker.start)
      if (keepStart > from) removals.add(from until keepStart)
      from = minOf(end, marker.end)
      restored = true
    }
    if (end > from) removals.add(from until end)

    // Formatting whose whole content was deleted keeps its markers, dormant.
    // Removing them right away would break keyboards that replace a word by
    // deleting it and then inserting the new one.
    val emptied = mutableListOf<MarkdownMarker>()
    for (marker in index.overlapping((start - 1).coerceAtLeast(0), end + 1)) {
      if (marker in gone) continue
      val contentEnd = when (marker.role) {
        MarkerRole.CLOSE -> continue
        MarkerRole.OPEN -> index.partner(marker)?.start ?: continue
        MarkerRole.LINE -> old.indexOf('\n', marker.end).let { if (it == -1) old.length else it }
      }
      if (marker.end < start || contentEnd > end) continue
      emptied.add(marker)
      index.partner(marker)?.let { emptied.add(it) }
    }
    if (!restored && emptied.isEmpty()) return null

    val merged = merge(removals)
    fun removedBefore(pos: Int) = merged.sumOf { range ->
      if (range.first < pos) minOf(range.last + 1, pos) - range.first else 0
    }
    val result = StringBuilder(old.length)
    var last = 0
    for (range in merged) {
      result.append(old, last, range.first)
      last = range.last + 1
    }
    result.append(old, last, old.length)
    val dormant = emptied.sortedBy { it.start }.map { marker ->
      val shift = removedBefore(marker.start)
      marker.copy(start = marker.start - shift, end = marker.end - shift)
    }
    return Outcome(result.toString(), start - removedBefore(start), dormant)
  }

  // Backspace over hidden markers deletes the visible character before them.
  // When the markers start a heading or quote, that formatting is removed instead.
  private fun hiddenDeletion(
    old: String,
    start: Int,
    end: Int,
    hits: List<MarkdownMarker>,
    index: MarkerIndex,
  ): Outcome {
    var runStart = hits.first().start
    var line = hits.firstOrNull { it.role == MarkerRole.LINE }
    while (line == null) {
      val previous = index.endingAt(runStart) ?: break
      runStart = previous.start
      if (previous.role == MarkerRole.LINE) line = previous
    }
    if (line != null) {
      return Outcome(old.substring(0, line.start) + old.substring(line.end), line.start)
    }
    if (runStart == 0) return Outcome(old, end)

    var target = runStart - 1
    if (target > 0 && old[target].isLowSurrogate() && old[target - 1].isHighSurrogate()) target--
    return deletion(old, target, runStart, index)
      ?: Outcome(old.substring(0, target) + old.substring(runStart), target)
  }

  // A replacement that covered markers keeps them around the new text.
  private fun replacement(
    old: String,
    start: Int,
    end: Int,
    inserted: String,
    index: MarkerIndex,
  ): Outcome? {
    val hits = index.overlapping(start, end)
    if (hits.isEmpty()) return null
    var firstVisible = start
    for (marker in hits) {
      if (marker.start > firstVisible) break
      firstVisible = maxOf(firstVisible, marker.end)
    }
    val before = StringBuilder()
    val after = StringBuilder()
    for (marker in hits) {
      val part = old.substring(maxOf(start, marker.start), minOf(end, marker.end))
      if (marker.start < firstVisible) before.append(part) else after.append(part)
    }
    val result = old.substring(0, start) + before + inserted + after + old.substring(end)
    return Outcome(result, start + before.length + inserted.length)
  }

  private fun covers(markers: List<MarkdownMarker>, start: Int, end: Int): Boolean {
    var pos = start
    for (marker in markers) {
      if (marker.start > pos) return false
      pos = maxOf(pos, marker.end)
    }
    return pos >= end
  }

  private fun merge(ranges: List<IntRange>): List<IntRange> {
    val merged = mutableListOf<IntRange>()
    for (range in ranges.filter { !it.isEmpty() }.sortedBy { it.first }) {
      val last = merged.lastOrNull()
      if (last != null && range.first <= last.last + 1) {
        merged[merged.size - 1] = last.first..maxOf(last.last, range.last)
      } else {
        merged.add(range)
      }
    }
    return merged
  }

  // The single op that turns `current` into `desired`.
  fun diff(current: String, desired: String): TextOp? {
    if (current == desired) return null
    var prefix = 0
    val maxPrefix = minOf(current.length, desired.length)
    while (prefix < maxPrefix && current[prefix] == desired[prefix]) prefix++
    var suffix = 0
    while (
      suffix < current.length - prefix &&
      suffix < desired.length - prefix &&
      current[current.length - 1 - suffix] == desired[desired.length - 1 - suffix]
    ) suffix++
    return TextOp(prefix, current.length - suffix, desired.substring(prefix, desired.length - suffix))
  }
}
