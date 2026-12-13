import { ImportError, parseBackup, spaceError, validateFile } from '../lib/validate.js'
import { getMeta, markBackupPending, setMeta } from '../models/meta.js'
import { foldSameNames } from '../lib/fold-names.js'
import { migrate } from '../models/migrate.js'
import { db, USER_TABLES } from '../models/schema.js'
import { takeSnapshot } from './snapshot.js'

// One table: match by created_at, newest updated_at wins, equal keeps the local row (D39, D45).
// Reads the table once and writes only what changed.
async function mergeTable(name, incoming, counts) {
  const local = await db[name].toArray()
  const byTime = new Map(local.map((r) => [r.created_at, r]))
  const ids = new Map(local.map((r) => [r.id, r.created_at]))
  const puts = new Map()
  const drops = []
  for (const row of incoming) {
    const old = byTime.get(row.created_at)
    // The same id under another creation time would silently overwrite an unrelated entry.
    if (ids.has(row.id) && ids.get(row.id) !== row.created_at) {
      throw new ImportError('invalid_entry', 'This file has an invalid entry, so nothing was imported.', name)
    }
    if (old && row.updated_at <= old.updated_at) {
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

// D67: the same join, run when the app opens, for duplicates already on the device. Returns how many items it removed.
export async function joinExisting() {
  const tables = ['habits', 'habit_logs', 'categories', 'money'].map((n) => db[n])
  return db.transaction('rw', [...tables, db.meta], async () => {
    const joined = await joinSameNames()
    if (joined) await markBackupPending()
    return joined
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

// ARCHITECTURE "Import / merge rule": reject, migrate, validate, snapshot, then one transaction.
export async function importFile(text) {
  const file = migrate(parseBackup(text))
  validateFile(file)
  try {
    await takeSnapshot()
    const tables = USER_TABLES.map((name) => db[name])
    return await db.transaction('rw', [...tables, db.meta], async () => {
      const counts = { added: 0, updated: 0, removed: 0, unchanged: 0 }
      for (const name of USER_TABLES) await mergeTable(name, file.data[name], counts)
      const joined = await joinSameNames()
      await markBackupPending()
      return { ...counts, joined, settingsKept: await mergeSettings(file.settings) }
    })
  } catch (e) {
    throw spaceError(e)
  }
}
