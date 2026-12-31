import { isOlderVersion } from '../lib/note-history.js'
import { daysUsed } from '../lib/usage.js'
import { db, USER_TABLES } from '../models/schema.js'

// Days of use in the last 14, from every row's created_at, soft-deleted rows included (they were still a day of use).
// A kept older version of a note is left out: it is not a new entry, and its creation time is made up (D100).
export async function loadUsage(today) {
  const createdAts = []
  for (const name of USER_TABLES) {
    await db[name].each((row) => isOlderVersion(row) || createdAts.push(row.created_at))
  }
  return daysUsed(createdAts, today)
}
