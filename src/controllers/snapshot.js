import { BUSY, BUSY_MESSAGE, underBackupLockOrBusy } from '../lib/backup-lock.js'
import { localDate } from '../lib/date.js'
import { stamp } from '../lib/fold-names.js'
import { joinHistory } from '../lib/note-history.js'
import { spaceError } from '../lib/validate.js'
import { markBackupPending, setMeta } from '../models/meta.js'
import { migrate } from '../models/migrate.js'
import { db, USER_TABLES } from '../models/schema.js'
import { exportAll } from './export.js'

const KEEP_DAYS = 7

// One in-app copy per local day; a later one the same day replaces it, and the last 7 days are kept (D46).
// A restore passes its own id, "YYYY-MM-DD <time>", so its copy of the current data is never replaced; it goes when its day does (D97).
export async function takeSnapshot(now = new Date(), id = localDate(now)) {
  const data = await exportAll(now)
  await db.transaction('rw', db.snapshots, async () => {
    await db.snapshots.put({ id, taken_at: now.toISOString(), data })
    const ids = await db.snapshots.orderBy('id').primaryKeys()
    // D99: only days up to today count, so copies made while the device clock was ahead cannot push out a real one.
    const kept = [...new Set(ids.map((i) => i.slice(0, 10)))].filter((day) => day <= localDate(now)).slice(-KEEP_DAYS)
    await db.snapshots.bulkDelete(ids.filter((i) => i < kept[0]))
  })
}

// D99: an entry the restore brings back or changes counts as edited now, so an older edit or delete on another device cannot undo it.
function restored(name, row, mine, now) {
  if (mine?.updated_at === row.updated_at) return mine
  const newest = mine && mine.updated_at > row.updated_at ? mine : row
  const out = { ...row, updated_at: stamp(newest, now.toISOString()) }
  return name === 'notes' ? { ...out, history: joinHistory(row, mine ?? row, out) } : out
}

// Called at app start: only the first open of a local day takes one.
export async function snapshotOnOpen(now = new Date()) {
  if (!(await db.snapshots.get(localDate(now)))) await takeSnapshot(now)
}

export async function listSnapshots() {
  const all = await db.snapshots.orderBy('id').reverse().toArray()
  return all.map(({ id, taken_at }) => ({ id, taken_at }))
}

// Replaces all data with the snapshot's, after keeping the current data in a copy of its own.
// The screen asks for confirmation before calling this.
export async function restoreSnapshot(id, now = new Date()) {
  // It does not run beside a folder sync (Q5, user 2026-12-24); when another tab is saving it says so (answer 1).
  const done = await underBackupLockOrBusy(async () => {
    const snap = await db.snapshots.get(id) // read inside the lock, before the safety copy
    if (!snap) throw Object.assign(new Error(`No snapshot: ${id}`), { reason: 'no_snapshot' })
    const file = migrate(snap.data)
    try {
      await takeSnapshot(now, `${localDate(now)} ${now.toISOString()}`)
      const tables = USER_TABLES.map((name) => db[name])
      await db.transaction('rw', [...tables, db.meta], async () => {
        for (const name of USER_TABLES) {
          const mine = new Map((await db[name].toArray()).map((r) => [r.created_at, r]))
          await db[name].clear()
          await db[name].bulkAdd(file.data[name].map((row) => restored(name, row, mine.get(row.created_at), now)))
        }
        await markBackupPending()
        for (const key of ['country', 'currency']) {
          if (file.settings?.[key] != null) await setMeta(key, file.settings[key])
        }
      })
    } catch (e) {
      throw spaceError(e)
    }
  })
  if (done === BUSY) throw Object.assign(new Error(BUSY_MESSAGE), { reason: 'busy' })
}
