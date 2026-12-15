/**
 * Date-only arithmetic for the journey.
 *
 * The company's "today" is the date the server computes for that company in the
 * company's own timezone: the dashboards send it as `asOfDate`. Due dates are
 * date-only values in the same frame. So every comparison here is a comparison of two
 * date-only strings, and nothing reads a clock or a device timezone: an action due
 * today is not overdue at 09:00 in Cairo, at 09:00 in Los Angeles, or on a device whose
 * clock is a day wrong.
 *
 * A date-only string in `YYYY-MM-DD` sorts lexicographically in date order, which is
 * why these are plain string comparisons and not `Date` arithmetic.
 */

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/

/** A date-only value, or null when the string is missing or not in that shape. */
export function asDateOnly(value: string | null | undefined): string | null {
  if (!value) return null
  const head = value.slice(0, 10)
  return DATE_ONLY.test(head) ? head : null
}

/**
 * True when a record is past due.
 *
 * - a due date equal to the company's today is never overdue;
 * - a due date earlier than today is overdue, unless the record is closed;
 * - with no company today there is no answer, so nothing is marked overdue. Falling
 *   back to the device clock is exactly the bug this avoids.
 */
export function isPastDue(dueDate: string | null | undefined, companyToday: string | null | undefined, status: string | null | undefined): boolean {
  const due = asDateOnly(dueDate)
  const today = asDateOnly(companyToday)
  if (!due || !today) return false
  if (status === "closed") return false
  return due < today
}

/** Days from the company's today to a date: negative past, 0 today, positive ahead. */
export function daysFromToday(companyToday: string | null | undefined, date: string | null | undefined): number | null {
  const today = asDateOnly(companyToday)
  const target = asDateOnly(date)
  if (!today || !target) return null
  const toUtc = (value: string) => Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)))
  return Math.round((toUtc(target) - toUtc(today)) / 86_400_000)
}
