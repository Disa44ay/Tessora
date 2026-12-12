import { localDate } from './date.js'
import { periodsOf } from './habit-stats.js'

// Pure money statistics (ROADMAP Task 8). Totals are per currency and never added across currencies (D38, F21).
// An entry belongs to its local day. Ranges are "YYYY-MM-DD" days, both ends included.
const dayOf = (entry) => localDate(new Date(entry.occurred_at))
const inRange = (entry, start, end) => {
  const day = dayOf(entry)
  return day >= start && day <= end
}
const byCode = (a, b) => (a.currency < b.currency ? -1 : a.currency > b.currency ? 1 : 0)

function totalsOf(entries) {
  const byCurrency = new Map()
  for (const entry of entries) {
    const t = byCurrency.get(entry.currency) ?? { currency: entry.currency, income: 0, expense: 0 }
    t[entry.kind] += entry.amount_minor
    byCurrency.set(entry.currency, t)
  }
  return [...byCurrency.values()].sort(byCode)
}

export function periodTotals(entries, start, end) {
  return totalsOf(entries.filter((e) => inRange(e, start, end)))
}

// Only days that have entries, newest first.
export function dailyTotals(entries, start, end) {
  const days = new Map()
  for (const entry of entries.filter((e) => inRange(e, start, end))) {
    const day = dayOf(entry)
    days.set(day, [...(days.get(day) ?? []), entry])
  }
  return [...days.keys()]
    .sort()
    .reverse()
    .map((day) => ({ day, totals: totalsOf(days.get(day)) }))
}

// Calendar weeks, Monday to Sunday, cut at the ends of the range so they add up to its total. Newest first; a week with no entries has empty totals.
export function weeklyTotals(entries, start, end) {
  return periodsOf('week', start, end).map((week) => {
    const from = week.start < start ? start : week.start
    const to = week.end > end ? end : week.end
    return { start: from, end: to, totals: periodTotals(entries, from, to) }
  })
}

// Spending only (expenses), per currency and category, largest first, then by name.
export function categoryTotals(entries, start, end) {
  const sums = new Map()
  for (const e of entries.filter((x) => x.kind === 'expense' && inRange(x, start, end))) {
    const key = `${e.currency}|${e.category}`
    sums.set(key, { currency: e.currency, category: e.category, expense: (sums.get(key)?.expense ?? 0) + e.amount_minor })
  }
  return [...sums.values()].sort((a, b) => byCode(a, b) || b.expense - a.expense || (a.category < b.category ? -1 : 1))
}

// One local day's entries, newest first.
export function entriesOn(entries, day) {
  return entries.filter((e) => dayOf(e) === day).sort((a, b) => (a.occurred_at < b.occurred_at ? 1 : -1))
}
