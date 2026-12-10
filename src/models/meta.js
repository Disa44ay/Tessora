import { db } from './schema.js'

export async function getMeta(key) {
  const row = await db.meta.get(key)
  return row?.value
}

export async function setMeta(key, value) {
  await db.meta.put({ key, value })
}

// A new value on every change, so a change made while the backup file is being written is not lost (D50).
export async function markBackupPending() {
  await setMeta('backup_pending', crypto.randomUUID())
}
