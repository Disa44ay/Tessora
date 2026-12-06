import { db, USER_TABLES } from './schema.js'

// repo.js calls this inside its own transaction, so a row change and its log entry are saved together or not at all.
// shortcut: the log grows without limit (D14 sets no fixed limits); trim old entries if it ever slows the app or fills storage.
export function record(entry) {
  return db.undo_log.add(entry)
}

// Reverses the last operation. Returns false when there is nothing to undo.
// Only Dexie calls run inside the transaction: any other await would let it commit early.
export async function undo() {
  const tables = [...USER_TABLES.map((name) => db[name]), db.undo_log]
  return db.transaction('rw', tables, async () => {
    const entry = await db.undo_log.orderBy('seq').last()
    if (!entry) return false
    const now = new Date().toISOString()
    const table = db[entry.table]
    if (entry.op === 'add') {
      await table.update(entry.id, { deleted_at: now, updated_at: now })
    } else {
      // A new updated_at, not the old one: an import taken after the edit must not bring the undone edit back.
      await table.put({ ...entry.before, updated_at: now })
    }
    await db.undo_log.delete(entry.seq)
    return true
  })
}
