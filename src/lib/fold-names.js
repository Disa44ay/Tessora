import { combineDates } from './habits.js'
import { nameKey } from './names.js'

// D67 (user, 2026-12-13): after a merge, live habits (and live custom categories of one kind) with the same name,
// ignoring capitals and end spaces, become one. Pure: it returns only the rows to write, and `joined` counts the items removed.
// The oldest item is kept (equal creation time: the smaller id), so every device keeps the same one.
const older = (a, b) => (a.created_at !== b.created_at ? (a.created_at < b.created_at ? -1 : 1) : a.id < b.id ? -1 : 1)
// D39: the newest update wins; equal updates fall back to the later creation.
const newer = (a, b) => (a.updated_at !== b.updated_at ? a.updated_at > b.updated_at : a.created_at > b.created_at)

function groups(rows, keyOf) {
  const map = new Map()
  for (const row of rows.filter((r) => r.deleted_at === null)) {
    const key = keyOf(row)
    map.set(key, [...(map.get(key) ?? []), row])
  }
  return [...map.values()].filter((g) => g.length > 1).map((g) => g.sort(older))
}

const removed = (row, now) => ({ ...row, updated_at: now, deleted_at: now })

function foldHabits({ habits, habit_logs }, now) {
  const habitsOut = []
  const logsOut = []
  let joined = 0
  for (const [kept, ...losers] of groups(habits, (h) => nameKey(h.name))) {
    // D70: the kept habit covers the dates of every habit joined into it.
    const dates = losers.reduce((acc, l) => combineDates(acc, l), kept)
    if (dates.start_date !== kept.start_date || dates.end_date !== kept.end_date) habitsOut.push({ ...kept, ...dates, updated_at: now })
    for (const loser of losers) {
      joined++
      habitsOut.push(removed(loser, now))
      const live = (id) => habit_logs.filter((l) => l.habit_id === id && l.deleted_at === null)
      const latest = (rows) => rows.reduce((best, r) => (best && !newer(r, best) ? best : r), null)
      for (const day of new Set(live(loser.id).map((l) => l.date))) {
        const theirs = latest(live(loser.id).filter((l) => l.date === day))
        const mine = latest(live(kept.id).filter((l) => l.date === day))
        if (!mine) logsOut.push({ ...theirs, habit_id: kept.id, updated_at: now })
        else if (newer(theirs, mine)) logsOut.push({ ...mine, done: theirs.done, updated_at: now })
      }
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
        if (row.deleted_at === null && row.kind === loser.kind && row.category === loser.name) moneyOut.push({ ...row, category: kept.name, updated_at: now })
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
