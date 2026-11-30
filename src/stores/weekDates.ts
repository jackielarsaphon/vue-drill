import { useWeeksStore } from './Weeks.stores.ts'

// Which drill-log, fuel and downtime rows belong to a week is decided by their date, not
// by the week_id saved on them. Some rows carry another week's number: an entry saved
// before its week existed, or a Week ID changed afterwards (fuel and downtime have no
// foreign key to follow it), so they showed in the wrong week or in none.

function isoDay(d: any): string {
  if (d instanceof Date) {
    if (Number.isNaN(d.getTime())) return ''
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return String(d ?? '').slice(0, 10)
}

/** The week's first and last day (YYYY-MM-DD), or null when the week isn't known. */
export function weekDates(weekId: number, week?: any): { start: string; end: string } | null {
  const w = week && Number(week.week_id) === Number(weekId)
    ? week
    : useWeeksStore().weeks.find((x) => Number(x.week_id) === Number(weekId))
  if (!w) return null
  const start = isoDay(w.week_start)
  const end = isoDay(w.week_end)
  return start && end ? { start, end } : null
}

/** Narrows a query to the week's dates, or to its week_id when the dates aren't known. */
export function forWeek(query: any, weekId: number, dateColumn: string, week?: any) {
  const range = weekDates(weekId, week)
  return range ? query.gte(dateColumn, range.start).lte(dateColumn, range.end) : query.eq('week_id', weekId)
}

/**
 * Rows loaded for a week count as that week's, so the pages (which match rows on
 * week_id) show them, and editing one saves it under the week its date is in.
 * The number it was saved under stays in `saved_week_id`.
 */
export function asWeekRows(rows: any[], weekId: number) {
  const id = Number(weekId)
  return rows.map((r) => (Number(r.week_id) === id ? r : { ...r, week_id: id, saved_week_id: r.week_id }))
}
