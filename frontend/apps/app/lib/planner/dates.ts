import { getIntlLocale, t } from "@/lib/i18n"

/** Calendar days are `YYYY-MM-DD` in local time, so a due date stays the same day in every time zone. */
export function toDay(date: Date) {
  const pad = (value: number, length: number) => String(value).padStart(length, "0")
  return `${pad(date.getFullYear(), 4)}-${pad(date.getMonth() + 1, 2)}-${pad(date.getDate(), 2)}`
}

export function parseDay(day: string) {
  const [year, month, date] = day.split("-").map(Number)
  return new Date(year, month - 1, date)
}

export function addDays(day: string, count: number) {
  const date = parseDay(day)
  date.setDate(date.getDate() + count)
  return toDay(date)
}

export function getNextMonday(day: string) {
  return addDays(day, (8 - parseDay(day).getDay()) % 7 || 7)
}

export function formatDueDate(day: string, today: string, intlLocale: string | undefined = getIntlLocale()) {
  if (day === today) return t("planner.today")
  if (day === addDays(today, 1)) return t("planner.tomorrow")
  if (day === addDays(today, -1)) return t("planner.yesterday")

  const date = parseDay(day)
  if (day > today && day < addDays(today, 7)) {
    return date.toLocaleDateString(intlLocale, { weekday: "long" })
  }
  const sameYear = date.getFullYear() === parseDay(today).getFullYear()
  return date.toLocaleDateString(intlLocale, {
    day: "numeric",
    month: "short",
    year: sameYear ? undefined : "numeric",
  })
}

/** Names the day of a completion for use after a verb, as in "Completed today". */
export function formatCompletionDate(
  completedAt: string,
  today: string,
  intlLocale: string | undefined = getIntlLocale()
) {
  const day = toDay(new Date(completedAt))
  if (day === today) return t("planner.todayInline")
  if (day === addDays(today, -1)) return t("planner.yesterdayInline")
  return formatDueDate(day, today, intlLocale)
}

/** Weeks of a month starting on Monday; days outside the month are `null`. */
export function getMonthWeeks(year: number, month: number): (string | null)[][] {
  const leading = (new Date(year, month, 1).getDay() + 6) % 7
  const length = new Date(year, month + 1, 0).getDate()
  return Array.from({ length: Math.ceil((leading + length) / 7) }, (_, week) =>
    Array.from({ length: 7 }, (_, weekday) => {
      const date = week * 7 + weekday - leading + 1
      return date < 1 || date > length ? null : toDay(new Date(year, month, date))
    })
  )
}
