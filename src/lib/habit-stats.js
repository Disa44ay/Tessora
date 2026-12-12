import { localDate } from './date.js'
import { canTick, daysOfMonth } from './habits.js'

// Pure habit statistics (ROADMAP Task 8). Days are "YYYY-MM-DD" strings. `ticks` maps a habit id to the Set of its ticked days.
// A day counts for a habit when it is inside the habit's dates and not after today; a tick on any other day is ignored.
const percentOf = (ticked, countable) => (countable === 0 ? null : (ticked / countable) * 100)

export function statsFor(habits, ticks, days, today) {
  const perHabit = new Map()
  let countable = 0
  let ticked = 0
  for (const habit of habits) {
    let c = 0
    let t = 0
    for (const day of days) {
      if (!canTick(habit, day, today)) continue
      c++
      if (ticks.get(habit.id)?.has(day)) t++
    }
    perHabit.set(habit.id, { countable: c, ticked: t, percent: percentOf(t, c) })
    countable += c
    ticked += t
  }
  return { overall: { countable, ticked, percent: percentOf(ticked, countable) }, perHabit }
}

// A habit with no start date counts from its first day: the earlier of the day it was created and its first tick.
export function firstCountedDay(habit, tickDays) {
  if (habit.start_date) return habit.start_date
  return [localDate(new Date(habit.created_at)), ...tickDays].sort()[0]
}

// The average over days of (habits ticked / habits that count that day). Days where no habit counts are skipped.
export function dailyAverage(habits, ticks, days, today) {
  let sum = 0
  let n = 0
  for (const day of days) {
    const { overall } = statsFor(habits, ticks, [day], today)
    if (overall.percent === null) continue
    sum += overall.percent
    n++
  }
  return n === 0 ? null : sum / n
}

const noon = (day) => new Date(`${day}T12:00:00`) // local noon: adding whole days never skips a date at a clock change
const addDays = (day, n) => {
  const d = noon(day)
  d.setDate(d.getDate() + n)
  return localDate(d)
}
export const spanOf = (start, end) => {
  const out = []
  for (let d = start; d <= end; d = addDays(d, 1)) out.push(d)
  return out
}

// Calendar weeks start on Monday (user, 2026-12-12).
function boundsOf(kind, day) {
  const [y, m] = day.split('-').map(Number)
  if (kind === 'week') {
    const start = addDays(day, -((noon(day).getDay() + 6) % 7))
    return { key: start, start, end: addDays(start, 6) }
  }
  if (kind === 'month') {
    const month = daysOfMonth(y, m)
    return { key: day.slice(0, 7), start: month[0], end: month[month.length - 1] }
  }
  if (kind === 'year') return { key: String(y), start: `${y}-01-01`, end: `${y}-12-31` }
  throw new Error(`Unknown period: ${kind}`)
}

// The calendar weeks, months or years from the one holding `from` to the one holding `to`, newest first. Each has its key, start, end and days.
export function periodsOf(kind, from, to) {
  if (from > to) return []
  const out = []
  for (let b = boundsOf(kind, to); ; b = boundsOf(kind, addDays(b.start, -1))) {
    out.push({ ...b, days: spanOf(b.start, b.end) })
    if (b.start <= from) break
  }
  return out
}
