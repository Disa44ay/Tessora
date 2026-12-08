import { CURRENT_VERSION } from '../models/migrate.js'
import { minorDigits } from './currencies.js'
import { MoneyError } from './money.js'

// A rejected backup file. reason is an internal label; message is the approved text shown to the user.
export class ImportError extends Error {
  constructor(reason, message, where) {
    super(message)
    this.name = 'ImportError'
    this.reason = reason
    this.where = where // for developers, e.g. "money[0].amount_minor"
  }
}

const NOT_A_BACKUP = 'This file is not a Tessora backup.'
const INVALID = 'This file has an invalid entry, so nothing was imported.'

const ISO_ANY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

const isString = (v) => typeof v === 'string'
const isBool = (v) => typeof v === 'boolean'
const isIso = (v) => isString(v) && ISO_ANY.test(v) && !Number.isNaN(Date.parse(v))
// The exact toISOString() form. Rows match on created_at and compare updated_at as text (D39), so a looser time would not match.
const isStamp = (v) => isString(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v
const isDay = (v) => isString(v) && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const isKind = (v) => v === 'expense' || v === 'income'
const orNull = (check) => (v) => v === null || check(v)
const optional = (check) => (v) => v === undefined || v === null || check(v)

// Field rules from ARCHITECTURE "Data model". Every field is required unless wrapped in orNull or optional.
const BASE = {
  id: (v) => isString(v) && v !== '',
  created_at: isStamp,
  updated_at: isStamp,
  deleted_at: orNull(isStamp),
}
export const TABLE_FIELDS = {
  tasks: { title: isString, due: isIso, done: isBool },
  notes: { title: optional(isString), body: isString },
  money: { kind: isKind, amount_minor: Number.isSafeInteger, currency: isString, description: isString, category: isString, occurred_at: isIso },
  categories: { name: isString, kind: isKind },
  habits: { name: isString, start_date: orNull(isDay), end_date: orNull(isDay) },
  habit_logs: { habit_id: isString, date: isDay, done: isBool },
}

// Money rule shared by repo.js (at write time) and import validation. Throws MoneyError.
export function checkMoney(row) {
  if (!Number.isSafeInteger(row.amount_minor)) throw new MoneyError('not_whole', 'amount_minor must be a whole number')
  if (row.amount_minor <= 0) throw new MoneyError('zero', 'The amount must be more than zero.')
  if (minorDigits(row.currency) === undefined) throw new MoneyError('currency', 'This currency is not supported.')
}

// Turns a full-storage failure into the message the user sees; any other error passes through.
export function spaceError(e) {
  if (e.name !== 'QuotaExceededError' && e.inner?.name !== 'QuotaExceededError') return e
  return new ImportError('no_space', 'The device is out of space. Free some space and try again.')
}

// A refused save. The message names the field and says whether it is missing or wrong.
export class SaveError extends Error {
  constructor(reason, field, label) {
    super(`Could not save: the ${label} is ${reason === 'missing' ? 'missing' : 'not valid'}.`)
    this.name = 'SaveError'
    this.reason = reason
    this.field = field
  }
}

const LABELS = {
  body: 'text',
  due: 'due time',
  done: 'done mark',
  kind: 'type',
  occurred_at: 'date',
  start_date: 'start date',
  end_date: 'end date',
  habit_id: 'habit',
}
// Text that may not be left blank when saving. A money description may be empty.
const NOT_BLANK = ['tasks.title', 'notes.body', 'money.category', 'categories.name', 'habits.name', 'habit_logs.habit_id']

// Save-time check of one row, with the same field rules import uses. Called by repo.js.
export function checkRow(table, row) {
  if (table === 'money' && (row.amount_minor === undefined || row.amount_minor === null)) {
    throw new MoneyError('empty', 'Type an amount.')
  }
  for (const [field, check] of Object.entries(TABLE_FIELDS[table])) {
    const value = row[field]
    const label = LABELS[field] ?? field
    const blank = typeof value === 'string' && value.trim() === '' && NOT_BLANK.includes(`${table}.${field}`)
    if (blank) throw new SaveError('missing', field, label)
    if (field === 'amount_minor' || field === 'currency') continue // checkMoney gives these their own text
    if (!check(value)) throw new SaveError(value === undefined || value === null ? 'missing' : 'invalid', field, label)
  }
  if (table === 'money') checkMoney(row)
}

// Header checks, run on the raw text before migrate. Returns the parsed file.
export function parseBackup(text) {
  if (text.trim() === '') throw new ImportError('empty', 'This file is empty.')
  let file
  try {
    file = JSON.parse(text)
  } catch {
    throw new ImportError('unreadable', 'This file could not be read.')
  }
  const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v)
  if (!isObject(file) || file.app !== 'tessora' || !isObject(file.data)) throw new ImportError('not_backup', NOT_A_BACKUP)
  const version = file.schema_version
  if (!Number.isInteger(version) || version < 1) throw new ImportError('not_backup', NOT_A_BACKUP)
  if (version > CURRENT_VERSION) {
    throw new ImportError('newer_version', 'This file is from a newer version of Tessora. Update the app first.')
  }
  return file
}

function invalid(where) {
  return new ImportError('invalid_entry', INVALID, where)
}

// Row checks, run after migrate. Reads the file, never changes it.
export function validateFile(file) {
  const { settings, data } = file
  if (settings !== undefined && settings !== null) {
    const ok = typeof settings === 'object' && !Array.isArray(settings)
    if (!ok) throw invalid('settings')
    if (!optional(isString)(settings.country)) throw invalid('settings.country')
    if (!optional(isString)(settings.currency)) throw invalid('settings.currency')
    if (settings.currency != null && minorDigits(settings.currency) === undefined) throw invalid('settings.currency')
  }
  for (const name of Object.keys(data)) {
    if (!(name in TABLE_FIELDS)) throw invalid(name)
  }
  for (const [table, fields] of Object.entries(TABLE_FIELDS)) {
    const rows = data[table]
    if (!Array.isArray(rows)) throw invalid(table)
    rows.forEach((row, i) => {
      const at = `${table}[${i}]`
      if (row === null || typeof row !== 'object' || Array.isArray(row)) throw invalid(at)
      for (const [field, check] of Object.entries({ ...BASE, ...fields })) {
        if (!check(row[field])) throw invalid(`${at}.${field}`)
      }
      if (table === 'money') {
        try {
          checkMoney(row)
        } catch (e) {
          throw invalid(`${at}.${e.reason === 'currency' ? 'currency' : 'amount_minor'}`)
        }
      }
    })
  }
}
