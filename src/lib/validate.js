import { CURRENT_VERSION } from '../models/migrate.js'
import { minorDigits } from './currencies.js'
import { MoneyError } from './money.js'

// A rejected backup file. reason is an internal label; message is the approved text shown to the user.
export class ImportError extends Error {
  constructor(reason, message, where, problems = [], problemCount = problems.length) {
    super(message)
    this.name = 'ImportError'
    this.reason = reason
    this.where = where // for developers, e.g. "money[0].amount_minor"
    this.problems = problems // at most MAX_PROBLEMS, for the report file
    this.problemCount = problemCount
  }
}

const NOT_A_BACKUP = 'This file is not a Tessora backup.'
const INVALID = 'This file has an invalid entry, so nothing was imported.'

const ISO_ANY = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/
const DAY = /^\d{4}-\d{2}-\d{2}$/

const isString = (v) => typeof v === 'string'
const isBool = (v) => typeof v === 'boolean'
const isIso = (v) => isString(v) && ISO_ANY.test(v) && Number(v.slice(11, 13)) <= 23 && isDay(v.slice(0, 10)) && !Number.isNaN(Date.parse(v))
// The exact toISOString() form. Rows match on created_at and compare updated_at as text (D39), so a looser time would not match.
const isStamp = (v) => isString(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString() === v
export const isDay = (v) => isString(v) && DAY.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
const isKind = (v) => v === 'expense' || v === 'income'
const orNull = (check) => (v) => v === null || check(v)
const optional = (check) => (v) => v === undefined || v === null || check(v)

// Field rules from ARCHITECTURE "Data model", each with the wording used in the problems report.
// Every field is required unless wrapped in orNull or optional. Saving and importing use the same rules.
const STAMP = 'a date and time like 2026-12-01T08:00:00.000Z'
const text = [isString, 'must be text']
const bool = [isBool, 'must be true or false']
const kind = [isKind, 'must be expense or income']
const iso = [isIso, 'must be a date and time like 2026-12-01T08:00:00Z']
const day = (check) => [check, 'must be a date like 2026-12-01']
const BASE = {
  id: [(v) => isString(v) && v !== '', 'must be text that is not empty'],
  created_at: [isStamp, `must be ${STAMP}`],
  updated_at: [isStamp, `must be ${STAMP}`],
  deleted_at: [orNull(isStamp), `must be empty or ${STAMP}`],
}
export const TABLE_FIELDS = {
  tasks: { title: text, due: iso, done: bool },
  notes: { title: [optional(isString), 'must be text or empty'], body: text },
  money: {
    kind,
    amount_minor: [(v) => Number.isSafeInteger(v) && v > 0, 'must be a whole number above zero'],
    currency: [(v) => minorDigits(v) !== undefined, 'must be a supported currency code'],
    description: text,
    category: text,
    occurred_at: iso,
  },
  categories: { name: text, kind },
  habits: { name: text, start_date: day(isDay), end_date: day(isDay) }, // both dates are required (user, 2026-12-13)
  habit_logs: { habit_id: text, date: day(isDay), done: bool },
}
// Text that may not be left blank. A money description may be empty.
const NOT_BLANK = ['tasks.title', 'notes.body', 'money.category', 'categories.name', 'habits.name', 'habit_logs.habit_id']
const MAX_PROBLEMS = 100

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
// Save-time check of one row, with the same field rules import uses. Called by repo.js.
export function checkRow(table, row) {
  if (table === 'money' && (row.amount_minor === undefined || row.amount_minor === null)) {
    throw new MoneyError('empty', 'Type an amount.')
  }
  for (const [field, [check]] of Object.entries(TABLE_FIELDS[table])) {
    const value = row[field]
    const label = LABELS[field] ?? field
    const blank = typeof value === 'string' && value.trim() === '' && NOT_BLANK.includes(`${table}.${field}`)
    if (blank) throw new SaveError('missing', field, label)
    if (field === 'amount_minor' || field === 'currency') continue // checkMoney gives these their own text
    if (!check(value)) throw new SaveError(value === undefined || value === null ? 'missing' : 'invalid', field, label)
  }
  if (table === 'money') checkMoney(row)
}

// What a save may pass in: only fields the table has. A typo would otherwise be stored as a new field.
// Developer error, so no user text. Only the incoming fields are checked: an entry that came from a file may carry extras.
export function checkFields(table, fields) {
  for (const key of Object.keys(fields)) {
    if (!(key in TABLE_FIELDS[table])) throw new Error(`Unknown field: ${key}`)
  }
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

function problem(table, row, field, rule, value, where) {
  return { table, id: row?.id ?? null, created_at: row?.created_at ?? null, field, rule, value, where }
}

export function tableProblems(table, rows, out) {
  if (!Array.isArray(rows)) return out.push(problem(table, null, null, 'must be a list of entries', undefined, table))
  const ids = new Set()
  const times = new Set()
  rows.forEach((row, i) => {
    const at = `${table}[${i}]`
    if (row === null || typeof row !== 'object' || Array.isArray(row)) {
      return out.push(problem(table, null, null, 'must be an entry', row, at))
    }
    for (const [field, [check, rule]] of Object.entries({ ...BASE, ...TABLE_FIELDS[table] })) {
      const value = row[field]
      if (!check(value)) out.push(problem(table, row, field, rule, value, `${at}.${field}`))
      else if (NOT_BLANK.includes(`${table}.${field}`) && value.trim() === '') {
        out.push(problem(table, row, field, 'must not be blank', value, `${at}.${field}`))
      }
    }
    // The same rule as saving a habit: it cannot end before it starts (D71).
    if (table === 'habits' && isDay(row.start_date) && isDay(row.end_date) && row.end_date < row.start_date) {
      out.push(problem(table, row, 'end_date', 'must not be before the start date', row.end_date, `${at}.end_date`))
    }
    // Two entries sharing an id overwrite each other; sharing a creation time they are merged as one (D39).
    for (const [field, seen] of [['id', ids], ['created_at', times]]) {
      if (seen.has(row[field])) out.push(problem(table, row, field, 'must differ from every other entry in this table', row[field], `${at}.${field}`))
      seen.add(row[field])
    }
  })
}

export function settingsProblems(settings, out) {
  const bad = (field, rule, value) => out.push(problem('settings', null, field, rule, value, field ? `settings.${field}` : 'settings'))
  if (typeof settings !== 'object' || Array.isArray(settings)) return bad(null, 'must be an object', settings)
  for (const field of ['country', 'currency']) {
    if (!optional(isString)(settings[field])) bad(field, 'must be text or empty', settings[field])
  }
  if (isString(settings.currency) && minorDigits(settings.currency) === undefined) {
    bad('currency', 'must be a supported currency code', settings.currency)
  }
}

// Row checks, run after migrate. Collects every problem, then refuses the file. Reads the file, never changes it.
export function validateFile(file) {
  const { settings, data } = file
  const out = []
  if (settings !== undefined && settings !== null) settingsProblems(settings, out)
  for (const name of Object.keys(data)) {
    if (!Object.hasOwn(TABLE_FIELDS, name)) out.push(problem(name, null, null, 'is not a table of this app', undefined, name))
  }
  for (const table of Object.keys(TABLE_FIELDS)) tableProblems(table, data[table], out)
  if (out.length) throw new ImportError('invalid_entry', INVALID, out[0].where, out.slice(0, MAX_PROBLEMS), out.length)
}

const cut = (s) => (s.length > 80 ? `${s.slice(0, 80)}…` : s)
// Text is cut at 80 characters; an object or list becomes its JSON text, cut the same way, so the report cannot grow with the file.
const clip = (v) => (typeof v === 'string' ? cut(v) : v !== null && typeof v === 'object' ? cut(JSON.stringify(v)) : (v ?? null))

// The file written next to a refused backup (tessora-backup-problems.json).
export function buildProblemsReport(error, file, now = new Date()) {
  return {
    app: 'tessora',
    kind: 'problems',
    created_at: now.toISOString(),
    file,
    reason: error.reason,
    message: error.message,
    problem_count: error.problemCount,
    problems: error.problems.map(({ where, value, ...rest }) => ({ ...rest, id: clip(rest.id), value: clip(value), at: where })),
  }
}
