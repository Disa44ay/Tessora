import { ImportError, parseBackup, spaceError, validateFile } from '../lib/validate.js'
import { getMeta, markBackupPending, setMeta } from '../models/meta.js'
import { foldSameNames } from '../lib/fold-names.js'
import { combineDates } from '../lib/habits.js'
import { migrate } from '../models/migrate.js'
import { db, USER_TABLES } from '../models/schema.js'
import { takeSnapshot } from './snapshot.js'

// A new edit time for a row whose dates were widened: later than the row it came from, so the other device takes it.
function bumped(winner) {
  const now = new Date().toISOString()
  return now > winner.updated_at ? now : new Date(Date.parse(winner.updated_at) + 1).toISOString()
}

// One table: match by created_at, newest updated_at wins, equal keeps the local row (D39, D45).
// D70: for a habit on both devices the winner gives the other fields, and the dates are the earliest start and the latest end.
// Reads the table once and writes only what changed.
async function mergeTable(name, incoming, counts, recover = false) {
  const local = await db[name].toArray()
  const byTime = new Map(local.map((r) => [r.created_at, r]))
  const ids = new Map(local.map((r) => [r.id, r.created_at]))
  const puts = new Map()
  const drops = []
  for (const incomingRow of incoming) {
    let row = incomingRow
    const old = byTime.get(row.created_at)
    // The same id under another creation time would silently overwrite an unrelated entry.
    if (ids.has(row.id) && ids.get(row.id) !== row.created_at) {
      if (recover) { // D72: recovery skips the row and counts it; a normal import refuses the whole file (D53)
        counts.clashed++
        if (row.deleted_at === null) counts.clashedLive++
        continue
      }
      throw new ImportError('invalid_entry', 'This file has an invalid entry, so nothing was imported.', name)
    }
    let widened = false
    if (name === 'habits' && old && old.deleted_at === null && row.deleted_at === null && row.updated_at !== old.updated_at) {
      const winner = row.updated_at > old.updated_at ? row : old
      const dates = combineDates(old, row)
      if (dates.start_date !== winner.start_date || dates.end_date !== winner.end_date) {
        row = { ...winner, ...dates, updated_at: bumped(winner) }
        widened = true
      }
    }
    if (old && !widened && row.updated_at <= old.updated_at) {
      counts.unchanged++
      continue
    }
    const gone = row.deleted_at !== null
    if (!old) counts[gone ? 'unchanged' : 'added']++
    else if (gone) counts[old.deleted_at === null ? 'removed' : 'unchanged']++
    else counts.updated++
    if (old && old.id !== row.id) {
      drops.push(old.id)
      puts.delete(old.id)
    }
    byTime.set(row.created_at, row)
    puts.set(row.id, row)
  }
  await db[name].bulkDelete(drops)
  await db[name].bulkPut([...puts.values()])
}

// D67: joins live habits and custom categories whose names match, after the rows are merged. Returns how many items it removed.
async function joinSameNames() {
  const [habits, habit_logs, categories, money] = await Promise.all(['habits', 'habit_logs', 'categories', 'money'].map((n) => db[n].toArray()))
  const out = foldSameNames({ habits, habit_logs, categories, money }, new Date().toISOString())
  for (const name of ['habits', 'habit_logs', 'categories', 'money']) await db[name].bulkPut(out[name])
  return out.joined
}

// D70: the live habits on this device, keyed by creation time, so a merge can tell which ones changed dates.
async function liveHabitDates() {
  const rows = (await db.habits.toArray()).filter((h) => h.deleted_at === null)
  return new Map(rows.map((h) => [h.created_at, { name: h.name, start_date: h.start_date, end_date: h.end_date }]))
}

// Habits that were already here and now have other dates, as { name, start_date, end_date } (the dates they have now).
function changedDates(before, after) {
  const changed = []
  for (const [key, was] of before) {
    const now = after.get(key)
    if (now && (now.start_date !== was.start_date || now.end_date !== was.end_date)) changed.push(now)
  }
  return changed
}

// D67: the same join, run when the app opens, for duplicates already on the device.
// Returns how many items it removed and which habits ended up with other dates.
export async function joinExisting() {
  const tables = ['habits', 'habit_logs', 'categories', 'money'].map((n) => db[n])
  return db.transaction('rw', [...tables, db.meta], async () => {
    const before = await liveHabitDates()
    const joined = await joinSameNames()
    if (joined) await markBackupPending()
    return { joined, datesChanged: changedDates(before, await liveHabitDates()) }
  })
}

// Settings come from the file only when this device has none. Returns true when the device's differ and were kept.
async function mergeSettings(settings) {
  let kept = false
  for (const key of ['country', 'currency']) {
    const value = settings?.[key]
    if (value == null) continue
    const mine = await getMeta(key)
    if (mine == null) await setMeta(key, value)
    else if (mine !== value) kept = true
  }
  return kept
}

// Ticks whose habit is in neither the file nor this device, deleted habits included (the same set splitReadable uses, D72).
async function orphanTicks(file) {
  const known = new Set([...file.data.habits.map((h) => h.id), ...(await db.habits.toArray()).map((h) => h.id)])
  return file.data.habit_logs.flatMap((l, i) => (known.has(l.habit_id) ? [] : [i]))
}

// ARCHITECTURE "Import / merge rule": reject, migrate, validate, snapshot, then one transaction.
// A tick of an unknown habit refuses the file as invalid (user, 2026-12-24), so D72 recovery can still restore the rest.
// lenient is for the folder paths (D52): the file is accepted and those ticks are left out.
export async function importFile(text, { lenient = false } = {}) {
  const file = migrate(parseBackup(text))
  validateFile(file)
  const orphans = await orphanTicks(file)
  if (orphans.length) {
    if (!lenient) {
      const problems = orphans.slice(0, 100).map((i) => {
        const l = file.data.habit_logs[i]
        return { table: 'habit_logs', id: l.id, created_at: l.created_at, field: 'habit_id', rule: 'must be a habit in the file or on this device', value: l.habit_id, where: `habit_logs[${i}].habit_id` }
      })
      throw new ImportError('invalid_entry', 'This file has an invalid entry, so nothing was imported.', problems[0].where, problems, orphans.length)
    }
    const skip = new Set(orphans)
    file.data.habit_logs = file.data.habit_logs.filter((_, i) => !skip.has(i))
  }
  return mergeFile(file)
}

// The merge itself. recover (D72) is for a file already cleaned by splitReadable: an id clash skips that row instead of refusing the file.
export async function mergeFile(file, { recover = false } = {}) {
  try {
    await takeSnapshot()
    const tables = USER_TABLES.map((name) => db[name])
    return await db.transaction('rw', [...tables, db.meta], async () => {
      const counts = { added: 0, updated: 0, removed: 0, unchanged: 0, ...(recover && { clashed: 0, clashedLive: 0 }) }
      const before = await liveHabitDates()
      for (const name of USER_TABLES) await mergeTable(name, file.data[name], counts, recover)
      const joined = await joinSameNames()
      await markBackupPending()
      return { ...counts, joined, datesChanged: changedDates(before, await liveHabitDates()), settingsKept: await mergeSettings(file.settings) }
    })
  } catch (e) {
    throw spaceError(e)
  }
}
