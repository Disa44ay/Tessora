import { localDate } from '../lib/date.js'
import { db } from '../models/schema.js'
import { exportAll } from './export.js'

const KEEP_DAYS = 7

// One in-app copy per local day; a later one the same day replaces it, and the last 7 days are kept (D46).
export async function takeSnapshot(now = new Date()) {
  const data = await exportAll(now)
  await db.transaction('rw', db.snapshots, async () => {
    await db.snapshots.put({ id: localDate(now), taken_at: now.toISOString(), data })
    const days = await db.snapshots.orderBy('id').primaryKeys()
    await db.snapshots.bulkDelete(days.slice(0, -KEEP_DAYS))
  })
}
