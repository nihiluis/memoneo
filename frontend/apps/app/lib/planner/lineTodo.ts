import { t } from "@/lib/i18n"
import { addDays, getNextMonday } from "./dates"

/** Text of a note line without its markdown markers, to use as a to-do's title. */
export function getLineTodoTitle(line: string) {
  return line
    .replace(/^\s*(?:>\s*)*(?:#{1,6}\s+|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)?/, "")
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/(\*\*|__|~~|`)(.+?)\1/g, "$2")
    .replace(/(^|\W)([*_])(\S(?:.*?\S)?)\2(?=\W|$)/g, "$1$3")
    .trim()
}

/** Days a line can be dropped on. */
export function getDropDays(today: string) {
  const tomorrow = addDays(today, 1)
  const monday = getNextMonday(today)
  return [
    { day: today, title: t("planner.today"), inlineTitle: t("planner.todayInline") },
    { day: tomorrow, title: t("planner.tomorrow"), inlineTitle: t("planner.tomorrowInline") },
    // On a Sunday, tomorrow already is next Monday.
    {
      day: monday === tomorrow ? addDays(monday, 7) : monday,
      title: monday === tomorrow ? t("planner.inAWeek") : t("planner.nextWeek"),
      inlineTitle: monday === tomorrow ? t("planner.inAWeekInline") : t("planner.nextWeekInline"),
    },
  ]
}
