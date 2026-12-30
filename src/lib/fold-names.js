import { combineDates } from './habits.js'
import { nameKey } from './names.js'

// D67 (user, 2026-12-13): after a merge, live habits (and live custom categories of one kind) with the same name,
// ignoring capitals and end spaces, become one. Pure: it returns only the rows to write, and `joined` counts the items removed.
// The oldest item is kept (equal creation time: the smaller id), so every device keeps the same one.
const older = (a, b) => (a.created_at !== b.created_at ? (a.created_at < b.created_at ? -1 : 1) : a.id < b.id ? -1 : 1)
// D39: the newest update wins; equal updates fall back to the later creation.
export const newer = (a, b) => (a.updated_at !== b.updated_at ? a.updated_at > b.updated_at : a.created_at > b.created_at)

function groups(rows, keyOf) {
  const map = new Map()
  for (const row of rows.filter((r) => r.deleted_at === null)) {
    const key = keyOf(row)
    map.set(key, [...(map.get(key) ?? []), row])
  }
  return [...map.values()].filter((g) => g.length > 1).map((g) => g.sort(older))
}

// A row changed by a join is stamped later than the edit time it already had, so a device clock that is behind cannot undo the join (as `bumped` in import.js).
export const stamp = (row, now) => (now > row.updated_at ? now : new Date(Date.parse(row.updated_at) + 1).toISOString())
const removed = (row, now) => {
  const at = stamp(row, now)
  return { ...row, updated_at: at, deleted_at: at }
}

function foldHabits({ habits, habit_logs }, now) {
  const habitsOut = []
  const logsOut = []
  let joined = 0
  // The live ticks of each habit by day, built once.
  const ticks = new Map()
  for (const log of habit_logs) {
    if (log.deleted_at !== null) continue
    if (!ticks.has(log.habit_id)) ticks.set(log.habit_id, new Map())
    const days = ticks.get(log.habit_id)
    days.set(log.date, [...(days.get(log.date) ?? []), log])
  }
  const latest = (rows) => rows.reduce((best, r) => (best && !newer(r, best) ? best : r), null)
  for (const [kept, ...losers] of groups(habits, (h) => nameKey(h.name))) {
    // D70 as changed (user, 2026-12-26): the kept habit takes the earliest start of every habit joined into it.
    const dates = losers.reduce((acc, l) => combineDates(acc, l), kept)
    if (dates.start_date !== kept.start_date) habitsOut.push({ ...kept, ...dates, updated_at: stamp(kept, now) })
    joined += losers.length
    for (const loser of losers) habitsOut.push(removed(loser, now))
    // D39, D67: for each day the newest tick among the kept habit and every removed habit stays, as one row on the kept habit.
    const days = new Set([kept, ...losers].flatMap((h) => [...(ticks.get(h.id)?.keys() ?? [])]))
    for (const day of days) {
      const mine = ticks.get(kept.id)?.get(day) ?? []
      const winner = latest([kept, ...losers].flatMap((h) => ticks.get(h.id)?.get(day) ?? []))
      if (mine.includes(winner)) continue
      const own = latest(mine)
      if (!own) logsOut.push({ ...winner, habit_id: kept.id, updated_at: stamp(winner, now) })
      else logsOut.push({ ...own, done: winner.done, updated_at: stamp(own, now) })
    }
  }
  return { habits: habitsOut, habit_logs: logsOut, joined }
}

function foldCategories({ categories, money }, now) {
  const categoriesOut = []
  const moneyOut = []
  for (const [kept, ...losers] of groups(categories, (c) => `${c.kind}|${nameKey(c.name)}`)) {
    for (const loser of losers) {
      categoriesOut.push(removed(loser, now))
      if (loser.name === kept.name) continue
      for (const row of money) {
        if (row.deleted_at === null && row.kind === loser.kind && row.category === loser.name) moneyOut.push({ ...row, category: kept.name, updated_at: stamp(row, now) })
      }
    }
  }
  return { categories: categoriesOut, money: moneyOut, joined: categoriesOut.length }
}

export function foldSameNames({ habits, habit_logs, categories, money }, now) {
  const h = foldHabits({ habits, habit_logs }, now)
  const c = foldCategories({ categories, money }, now)
  return { habits: h.habits, habit_logs: h.habit_logs, categories: c.categories, money: c.money, joined: h.joined + c.joined }
}
