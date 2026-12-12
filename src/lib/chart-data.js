import { localDate } from './date.js'
import { periodsOf, spanOf, statsFor } from './habit-stats.js'
import { daysOfMonth } from './habits.js'
import { categoryTotals, periodTotals } from './money-stats.js'

// Pure data for the dashboard charts (ROADMAP Task 8; user 2026-12-13). Days are "YYYY-MM-DD".
//   daily   = every day of one month
//   weekly  = the Monday-to-Sunday weeks of one month, cut at the month ends (the weeks add up to the month)
//   monthly = the 12 months of one year
//   yearly  = every year from the first with data to the later of this year and the last with data
// Currencies are never added together (D38): money bars and pies come out once per currency.
const pad = (n) => String(n).padStart(2, '0')
const entryDay = (e) => localDate(new Date(e.occurred_at))

function bucketsFor(view, year, month, years) {
  if (view === 'daily') return daysOfMonth(year, month).map((day) => ({ key: day, label: day.slice(8), start: day, end: day }))
  if (view === 'weekly') {
    const days = daysOfMonth(year, month)
    const first = days[0]
    const last = days[days.length - 1]
    return periodsOf('week', first, last)
      .reverse()
      .map((w) => {
        const start = w.start < first ? first : w.start
        const end = w.end > last ? last : w.end
        return { key: start, label: `${start.slice(8)}-${end.slice(8)}`, start, end }
      })
  }
  if (view === 'monthly') {
    return Array.from({ length: 12 }, (_, i) => {
      const days = daysOfMonth(year, i + 1)
      return { key: `${year}-${pad(i + 1)}`, label: pad(i + 1), start: days[0], end: days[days.length - 1] }
    })
  }
  if (view === 'yearly') {
    if (!years) return []
    return Array.from({ length: years.to - years.from + 1 }, (_, i) => {
      const y = years.from + i
      return { key: String(y), label: String(y), start: `${y}-01-01`, end: `${y}-12-31` }
    })
  }
  throw new Error(`Unknown view: ${view}`)
}

// habits: live habits whose start_date is already set (see firstCountedDay); ticks: Map habit id -> Set of ticked days;
// entries: live money rows.
export function buildCharts({ view, year, month, today, habits, ticks, entries }) {
  const dataDays = [...habits.map((h) => h.start_date), ...entries.map(entryDay)].filter(Boolean).sort()
  const years = dataDays.length
    ? { from: Number(dataDays[0].slice(0, 4)), to: Math.max(Number(today.slice(0, 4)), Number(dataDays[dataDays.length - 1].slice(0, 4))) }
    : null
  const buckets = bucketsFor(view, year, month, years)
  if (buckets.length === 0) return { buckets, habits: [], money: [], pies: [] }
  const start = buckets[0].start
  const end = buckets[buckets.length - 1].end

  const habitBars = buckets.map((b) => {
    const { countable, ticked, percent } = statsFor(habits, ticks, spanOf(b.start, b.end), today).overall
    return { key: b.key, label: b.label, countable, ticked, percent }
  })
  const money = periodTotals(entries, start, end).map(({ currency }) => {
    const own = entries.filter((e) => e.currency === currency)
    return {
      currency,
      bars: buckets.map((b) => {
        const t = periodTotals(own, b.start, b.end)[0]
        return { key: b.key, label: b.label, income: t?.income ?? 0, expense: t?.expense ?? 0 }
      }),
    }
  })
  const pies = []
  for (const { currency, category, expense } of categoryTotals(entries, start, end)) {
    if (pies.at(-1)?.currency !== currency) pies.push({ currency, slices: [] })
    pies.at(-1).slices.push({ category, expense })
  }
  return { buckets, habits: habitBars, money, pies }
}
