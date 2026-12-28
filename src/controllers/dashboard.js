import { buildCharts } from '../lib/chart-data.js'
import { dailyAverage, periodsOf, spanOf, statsFor } from '../lib/habit-stats.js'
import { localDate } from '../lib/date.js'
import { daysOfMonth, inHabitDates } from '../lib/habits.js'
import { categoryTotals, dailyTotals, entriesOn, periodTotals, weeklyTotals } from '../lib/money-stats.js'
import { focusTasks } from '../lib/tasks.js'
import { list } from '../models/repo.js'
import { db } from '../models/schema.js'
import { newest } from './habits.js'
import { loadMoney } from './money.js'
import { loadNotes } from './notes.js'
import { loadTasks } from './tasks.js'

// Dashboard data (ROADMAP Task 8). Everything is computed from the stored rows, never stored (schema-change rule).
const withPercent = ({ countable, ticked, percent }) => ({ countable, ticked, percent })

// Live habits in creation order, each with its start day set (a habit with no start date counts from its first day), and the Map of habit id -> Set of ticked days.
async function loadHabitData() {
  const habits = (await list('habits')).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const byId = new Map(habits.map((h) => [h.id, h]))
  const latest = new Map()
  for (const r of await list('habit_logs')) {
    const key = `${r.habit_id}|${r.date}`
    latest.set(key, latest.has(key) ? newest(latest.get(key), r) : r)
  }
  const ticks = new Map()
  for (const r of latest.values()) {
    if (!r.done || !byId.has(r.habit_id)) continue
    if (!ticks.has(r.habit_id)) ticks.set(r.habit_id, new Set())
    ticks.get(r.habit_id).add(r.date)
  }
  return { effective: habits, ticks }
}

// Habit percentages for every habit, overall, and every calendar week, month and year back to the first counted day. `today` is "YYYY-MM-DD".
export async function loadHabitDashboard(today) {
  const { effective, ticks } = await loadHabitData()
  if (effective.length === 0) {
    return { habits: [], overall: { countable: 0, ticked: 0, percent: null }, dailyAverage: null, weeks: [], months: [], years: [] }
  }
  const from = effective.map((h) => h.start_date).sort()[0]
  const days = from > today ? [] : spanOf(from, today)
  const { overall, perHabit } = statsFor(effective, ticks, days, today)
  const periods = (kind) =>
    from > today
      ? []
      : periodsOf(kind, from, today).map((p) => ({ key: p.key, start: p.start, end: p.end, ...withPercent(statsFor(effective, ticks, p.days, today).overall) }))
  return {
    habits: effective.map((h) => ({ id: h.id, name: h.name, ...withPercent(perHabit.get(h.id)) })),
    overall: withPercent(overall),
    dailyAverage: dailyAverage(effective, ticks, days, today),
    weeks: periods('week'),
    months: periods('month'),
    years: periods('year'),
  }
}

// One month of money: totals per currency, days with entries, calendar weeks, and spending by category (expenses only).
export async function loadMoneyDashboard(year, month) {
  const { entries } = await loadMoney(year, month)
  const days = daysOfMonth(year, month)
  const first = days[0]
  const last = days[days.length - 1]
  return {
    totals: periodTotals(entries, first, last),
    daily: dailyTotals(entries, first, last),
    weekly: weeklyTotals(entries, first, last),
    categories: categoryTotals(entries, first, last),
  }
}

// One day's money entries, newest first, for the read-only list under a tapped day.
export async function loadDay(day) {
  return entriesOn(await list('money'), day)
}

// Chart data for one view: 'daily', 'weekly', 'monthly' or 'yearly' (see src/lib/chart-data.js).
export async function loadCharts(view, year, month, today) {
  const { effective, ticks } = await loadHabitData()
  return buildCharts({ view, year, month, today, habits: effective, ticks, entries: await list('money') })
}

// The four cards on Today (user, 2026-12-26). Habits: ticked of the habits started by today, plus the last 7 days with a flag for
// days that have any tick. Money: this month's income and expense per currency (no net figure, D60). To-dos: pending only.
export async function loadTodaySummary(now) {
  const today = localDate(now)
  const { effective, ticks } = await loadHabitData()
  const started = effective.filter((h) => h.start_date <= today)
  const week = Array.from({ length: 7 }, (_, i) => localDate(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 6 + i))).map((day) => ({
    day,
    ticked: effective.some((h) => inHabitDates(h, day) && ticks.get(h.id)?.has(day)),
  }))
  const days = daysOfMonth(now.getFullYear(), now.getMonth() + 1)
  const { entries } = await loadMoney(now.getFullYear(), now.getMonth() + 1)
  const { tasks } = await loadTasks(now)
  return {
    habits: {
      ticked: started.filter((h) => ticks.get(h.id)?.has(today)).length,
      total: started.length,
      week,
      // D79: the Daily Habits card. One row per started habit, the same set as the stat card; `names` is every live habit, so a starter chip hides once its habit exists (D78).
      rows: started.map((h) => ({
        id: h.id,
        name: h.name,
        days: week.map(({ day }) => ({ day, counted: inHabitDates(h, day), ticked: ticks.get(h.id)?.has(day) ?? false })),
      })),
      names: effective.map((h) => h.name),
    },
    money: periodTotals(entries, days[0], days[days.length - 1]),
    // D80: any live money entry in any month, so the Money Snapshot button hides once the user has started. One first-match read, not a count (D14).
    hasMoney: (await db.money.filter((m) => m.deleted_at === null).first()) !== undefined,
    focus: focusTasks(tasks, now).map((t) => ({ id: t.id, title: t.title })), // D79: Today's Focus
    todos: tasks.filter((t) => t.status === 'pending').length,
    notes: (await loadNotes('')).length,
  }
}
