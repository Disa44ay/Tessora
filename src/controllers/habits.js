import { canTick, datesProblem, daysOfMonth, hasHabitName, inHabitDates } from '../lib/habits.js'
import { add, list, softDelete, update } from '../models/repo.js'
import { db } from '../models/schema.js'

// Habit screens call these (ROADMAP Task 4). A rejected case returns { status: 'rejected', reason } with a stable reason;
// the screen turns the reason into a message (D42).
const rejected = (reason) => ({ status: 'rejected', reason })

// A deleted or missing habit is a known case; any other error is a bug and propagates.
const isGone = (e) => e.message === 'This entry no longer exists.'

function problem(fields, habits, exceptId) {
  if ('name' in fields) {
    if (!fields.name.trim()) return 'blank_name'
    // shortcut: checked before saving, so two tabs saving the same name at once could both pass; add a unique index if that ever matters.
    if (hasHabitName(habits, fields.name, exceptId)) return 'name_taken'
  }
  return null
}

export async function addHabit({ name, start_date }) {
  const reason = problem({ name }, await list('habits')) ?? datesProblem(start_date)
  if (reason) return rejected(reason)
  return { status: 'saved', habit: await add('habits', { name, start_date }) }
}

export async function editHabit(id, patch) {
  const habits = await list('habits')
  const current = habits.find((h) => h.id === id)
  if (!current) return rejected('no_habit')
  const merged = { ...current, ...patch }
  const reason = problem(patch, habits, id) ?? datesProblem(merged.start_date)
  if (reason) return rejected(reason)
  try {
    return { status: 'saved', habit: await update('habits', id, patch) }
  } catch (e) {
    if (isGone(e)) return rejected('no_habit')
    throw e
  }
}

// The screen asks "Confirm delete?" first (core rule 4). The habit's ticks stay stored but are hidden.
export async function deleteHabit(id) {
  try {
    await softDelete('habits', id)
    return { status: 'deleted' }
  } catch (e) {
    if (isGone(e)) return rejected('no_habit')
    throw e
  }
}

// D39 can leave two rows for one habit and day. The newest update wins.
export function newest(a, b) {
  return a.updated_at !== b.updated_at ? (a.updated_at > b.updated_at ? a : b) : a.created_at > b.created_at ? a : b
}

async function logFor(habitId, day) {
  const rows = (await db.habit_logs.where('[habit_id+date]').equals([habitId, day]).toArray()).filter((r) => r.deleted_at === null)
  return rows.reduce((best, r) => (best ? newest(best, r) : r), null)
}

// today is "YYYY-MM-DD" in the device's time zone; the caller passes it so tests can fix it.
export async function setTick(habitId, day, done, today) {
  const habit = (await list('habits')).find((h) => h.id === habitId)
  if (!habit) return rejected('no_habit')
  if (day > today) return rejected('future_day')
  if (!canTick(habit, day, today)) return rejected('outside_dates')
  const log = await logFor(habitId, day)
  if (log) {
    if (log.done !== done) await update('habit_logs', log.id, { done })
  } else if (done) {
    await add('habit_logs', { habit_id: habitId, date: day, done: true })
  }
  return { status: 'saved' }
}

// User, 2026-12-30: the edit box of a habit with no start date suggests the day of its earliest tick, so saving it as is keeps every tick counted.
// Reads every log of the habit, not only the month on screen. Null when no day is ticked.
export async function firstTickDate(habitId) {
  const rows = await list('habit_logs', (r) => r.habit_id === habitId)
  const latest = new Map()
  for (const r of rows) latest.set(r.date, latest.has(r.date) ? newest(latest.get(r.date), r) : r)
  const days = [...latest.values()].filter((r) => r.done).map((r) => r.date).sort()
  return days[0] ?? null
}

// Live habits in creation order, and for each the set of ticked days this month that count (inside the habit's dates).
// `live` is every live habit, whatever the month: Active Habits and the starter chips do not depend on the month shown (D78, D79).
export async function loadMonth(year, month) {
  const days = daysOfMonth(year, month)
  const first = days[0]
  const last = days[days.length - 1]
  // A habit is listed from the month it starts; earlier months do not show it (user, 2026-12-26).
  const live = (await list('habits')).sort((a, b) => (a.created_at < b.created_at ? -1 : 1))
  const habits = live.filter((h) => !h.start_date || h.start_date <= last)
  const logs = await list('habit_logs', (r) => r.date >= first && r.date <= last)
  const latest = new Map()
  for (const r of logs) {
    const key = `${r.habit_id}|${r.date}`
    latest.set(key, latest.has(key) ? newest(latest.get(key), r) : r)
  }
  const byId = new Map(habits.map((h) => [h.id, h]))
  const ticks = new Map()
  for (const r of latest.values()) {
    const habit = byId.get(r.habit_id)
    if (!habit || !r.done || !inHabitDates(habit, r.date)) continue
    if (!ticks.has(habit.id)) ticks.set(habit.id, new Set())
    ticks.get(habit.id).add(r.date)
  }
  return { year, month, days, habits, live, ticks }
}
