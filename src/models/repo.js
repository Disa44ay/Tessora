import { minorDigits } from '../lib/currencies.js'
import { db, USER_TABLES } from './schema.js'
import { record } from './undo.js'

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

// Money is integer minor units with a known currency code, never a float. This is the write boundary.
function checkMoney(row) {
  if (!Number.isSafeInteger(row.amount_minor) || row.amount_minor <= 0) {
    throw new Error('amount_minor must be a positive whole number')
  }
  if (minorDigits(row.currency) === undefined) throw new Error(`Unknown currency code: ${row.currency}`)
}

async function liveRow(table, id) {
  const row = await table.get(id)
  if (!row || row.deleted_at !== null) throw new Error(`No such row: ${id}`)
  return row
}

export async function add(name, fields) {
  const table = tableFor(name)
  refuseBaseFields(fields)
  const now = new Date().toISOString()
  const row = { ...fields, id: crypto.randomUUID(), created_at: now, updated_at: now, deleted_at: null }
  if (name === 'money') checkMoney(row)
  return db.transaction('rw', table, db.undo_log, async () => {
    await table.add(row)
    await record({ table: name, id: row.id, op: 'add', before: null })
    return row
  })
}

export async function update(name, id, patch) {
  const table = tableFor(name)
  refuseBaseFields(patch)
  return db.transaction('rw', table, db.undo_log, async () => {
    const before = await liveRow(table, id)
    const row = { ...before, ...patch, updated_at: new Date().toISOString() }
    if (name === 'money') checkMoney(row)
    await table.put(row)
    await record({ table: name, id, op: 'update', before })
    return row
  })
}

export async function softDelete(name, id) {
  const table = tableFor(name)
  return db.transaction('rw', table, db.undo_log, async () => {
    const before = await liveRow(table, id)
    const now = new Date().toISOString()
    await table.put({ ...before, deleted_at: now, updated_at: now })
    await record({ table: name, id, op: 'delete', before })
  })
}

// Soft-deleted rows are hidden unless asked for. Filtered in JS because IndexedDB cannot index null.
export async function list(name, filter, { includeDeleted = false } = {}) {
  const rows = await tableFor(name).toArray()
  return rows.filter((r) => (includeDeleted || r.deleted_at === null) && (!filter || filter(r)))
}
