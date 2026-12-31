import { checkFields, checkRow } from '../lib/validate.js'
import { markBackupPending } from './meta.js'
import { db, USER_TABLES } from './schema.js'

const BASE_FIELDS = ['id', 'created_at', 'updated_at', 'deleted_at']

function tableFor(name) {
  if (!USER_TABLES.includes(name)) throw new Error(`Not a user table: ${name}`)
  return db[name]
}

function refuseBaseFields(fields) {
  for (const key of BASE_FIELDS) {
    if (key in fields) throw new Error(`repo sets ${key} itself`)
  }
}

// D100: a note remembers the edit times it grew from.
const withHistory = (name, before) => (name === 'notes' ? { history: [...(before.history ?? []), before.updated_at] } : {})

// D103: later than the version being changed, also when this device's clock is behind, or the next import would drop the change (D39).
// The step is random, so two devices that are both behind do not give different edits the same time, which would count as one edit (D45).
// shortcut: they still match once in 1000 times, store a device id with each edit if that ever matters.
function editTime(before) {
  const now = new Date().toISOString()
  if (now > before.updated_at) return now
  return new Date(Date.parse(before.updated_at) + 1 + Math.floor(Math.random() * 1000)).toISOString()
}

async function liveRow(table, id) {
  const row = await table.get(id)
  if (!row || row.deleted_at !== null) throw new Error('This entry no longer exists.')
  return row
}

// Entries are matched by created_at (D39), so two entries must never share one. If the clock has not moved since the last add, step forward a millisecond.
// shortcut: remembered per page load only; another open tab adding in the same millisecond is not covered, add an index on created_at to check the table if that ever matters.
let lastCreated = 0
function creationTime() {
  lastCreated = Math.max(Date.now(), lastCreated + 1)
  return new Date(lastCreated).toISOString()
}

export async function add(name, fields) {
  const table = tableFor(name)
  refuseBaseFields(fields)
  checkFields(name, fields)
  const now = creationTime()
  const row = { ...fields, id: crypto.randomUUID(), created_at: now, updated_at: now, deleted_at: null }
  checkRow(name, row)
  return db.transaction('rw', table, db.meta, async () => {
    await table.add(row)
    await markBackupPending()
    return row
  })
}

export async function update(name, id, patch) {
  const table = tableFor(name)
  refuseBaseFields(patch)
  checkFields(name, patch)
  return db.transaction('rw', table, db.meta, async () => {
    const before = await liveRow(table, id)
    const row = { ...before, ...patch, ...withHistory(name, before), updated_at: editTime(before) }
    checkRow(name, row)
    await table.put(row)
    await markBackupPending()
    return row
  })
}

export async function softDelete(name, id) {
  const table = tableFor(name)
  return db.transaction('rw', table, db.meta, async () => {
    const before = await liveRow(table, id)
    const now = editTime(before)
    await table.put({ ...before, ...withHistory(name, before), deleted_at: now, updated_at: now })
    await markBackupPending()
  })
}

// Soft-deleted rows are hidden unless asked for. Filtered in JS because IndexedDB cannot index null.
export async function list(name, filter, { includeDeleted = false } = {}) {
  const rows = await tableFor(name).toArray()
  return rows.filter((r) => (includeDeleted || r.deleted_at === null) && (!filter || filter(r)))
}
