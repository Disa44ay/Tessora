import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { USER_TABLES } from '../../src/models/schema.js'
import { ImportError, TABLE_FIELDS, checkMoney, parseBackup, validateFile } from '../../src/lib/validate.js'
import { MoneyError } from '../../src/lib/money.js'

const FIXTURE = readFileSync(new URL('../fixtures/export-v1.json', import.meta.url), 'utf8')
const fresh = () => JSON.parse(FIXTURE)

function reasonOf(fn) {
  try {
    fn()
  } catch (e) {
    expect(e).toBeInstanceOf(ImportError)
    return [e.reason, e.message]
  }
  return ['accepted']
}

const NOT_A_BACKUP = 'This file is not a Tessora backup.'
const INVALID = 'This file has an invalid entry, so nothing was imported.'

describe('table list', () => {
  it('matches the tables repo writes to', () => {
    expect(Object.keys(TABLE_FIELDS).sort()).toEqual([...USER_TABLES].sort())
  })
})

describe('parseBackup (header checks, before migrate)', () => {
  it('accepts the version 1 fixture', () => {
    expect(parseBackup(FIXTURE).schema_version).toBe(1)
  })

  const header = [
    ['', 'empty', 'This file is empty.'],
    ['   \n ', 'empty', 'This file is empty.'],
    ['{not json', 'unreadable', 'This file could not be read.'],
    ['[1,2', 'unreadable', 'This file could not be read.'],
    ['null', 'not_backup', NOT_A_BACKUP],
    ['[]', 'not_backup', NOT_A_BACKUP],
    ['"text"', 'not_backup', NOT_A_BACKUP],
  ]
  it.each(header)('%j is %s', (text, reason, message) => {
    expect(reasonOf(() => parseBackup(text))).toEqual([reason, message])
  })

  const edit = (change) => JSON.stringify({ ...fresh(), ...change })
  const cases = [
    ['a wrong app', edit({ app: 'other' }), 'not_backup'],
    ['a missing app', edit({ app: undefined }), 'not_backup'],
    ['a missing data', edit({ data: undefined }), 'not_backup'],
    ['data that is an array', edit({ data: [] }), 'not_backup'],
    ['a missing version', edit({ schema_version: undefined }), 'not_backup'],
    ['version 0', edit({ schema_version: 0 }), 'not_backup'],
    ['a negative version', edit({ schema_version: -1 }), 'not_backup'],
    ['a fractional version', edit({ schema_version: 1.5 }), 'not_backup'],
    ['a string version', edit({ schema_version: '1' }), 'not_backup'],
  ]
  it.each(cases)('rejects %s as not a backup', (_name, text, reason) => {
    expect(reasonOf(() => parseBackup(text))).toEqual([reason, NOT_A_BACKUP])
  })

  it('rejects a newer version with its own message', () => {
    expect(reasonOf(() => parseBackup(edit({ schema_version: 2 })))).toEqual([
      'newer_version',
      'This file is from a newer version of Tessora. Update the app first.',
    ])
  })
})

describe('validateFile (row checks, after migrate)', () => {
  it('accepts the version 1 fixture', () => {
    expect(() => validateFile(fresh())).not.toThrow()
  })

  it('does not change its input', () => {
    const file = fresh()
    validateFile(file)
    expect(file).toEqual(fresh())
  })

  it('keeps unknown extra fields (no rejection)', () => {
    const file = fresh()
    file.extra = 1
    file.data.tasks[0].note_from_a_script = 'x'
    expect(() => validateFile(file)).not.toThrow()
  })

  it('accepts a missing optional notes title', () => {
    const file = fresh()
    delete file.data.notes[0].title
    expect(() => validateFile(file)).not.toThrow()
  })

  describe('settings', () => {
    it.each([[undefined], [null], [{ country: null, currency: null }], [{}], [{ country: 'Japan', currency: 'JPY' }]])(
      'accepts %j',
      (settings) => {
        const file = fresh()
        if (settings === undefined) delete file.settings
        else file.settings = settings
        expect(() => validateFile(file)).not.toThrow()
      },
    )

    it.each([[{ country: 'Atlantis', currency: 'XXX' }], [{ currency: 5 }], [{ country: 5, currency: 'BDT' }], ['BDT'], [[]]])(
      'rejects %j',
      (settings) => {
        const file = fresh()
        file.settings = settings
        expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
      },
    )
  })

  describe('tables', () => {
    it('rejects an unknown table', () => {
      const file = fresh()
      file.data.snapshots = []
      expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
    })

    it.each(USER_TABLES)('rejects a missing %s table', (table) => {
      const file = fresh()
      delete file.data[table]
      expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
    })

    it('rejects a table that is not a list, or a row that is not an object', () => {
      const a = fresh()
      a.data.notes = {}
      expect(reasonOf(() => validateFile(a))[0]).toBe('invalid_entry')
      const b = fresh()
      b.data.notes = [null]
      expect(reasonOf(() => validateFile(b))[0]).toBe('invalid_entry')
    })
  })

  describe('base fields', () => {
    const stamp = '2026-12-01T08:00:00.000Z'
    const bad = [
      ['a missing id', { id: undefined }],
      ['an empty id', { id: '' }],
      ['a numeric id', { id: 5 }],
      ['a missing created_at', { created_at: undefined }],
      ['created_at without milliseconds', { created_at: '2026-12-01T08:00:00Z' }],
      ['created_at with an offset', { created_at: '2026-12-01T14:00:00.000+06:00' }],
      ['created_at that is not a date', { created_at: '2026-13-45T08:00:00.000Z' }],
      ['updated_at without milliseconds', { updated_at: '2026-12-01T08:00:00Z' }],
      ['a missing updated_at', { updated_at: undefined }],
      ['a missing deleted_at', { deleted_at: undefined }],
      ['a deleted_at that is not null or a time', { deleted_at: 'yes' }],
      ['deleted_at without milliseconds', { deleted_at: '2026-12-01T08:00:00Z' }],
    ]
    it.each(bad)('rejects %s', (_name, change) => {
      const file = fresh()
      Object.assign(file.data.tasks[0], change)
      expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
    })

    it('accepts a time-stamped deleted_at', () => {
      const file = fresh()
      file.data.tasks[0].deleted_at = stamp
      expect(() => validateFile(file)).not.toThrow()
    })
  })

  describe('each table field', () => {
    const bad = [
      ['tasks', { title: 5 }],
      ['tasks', { title: undefined }],
      ['tasks', { due: undefined }],
      ['tasks', { due: 'tomorrow' }],
      ['tasks', { done: 'no' }],
      ['tasks', { done: undefined }],
      ['notes', { body: undefined }],
      ['notes', { body: 5 }],
      ['notes', { title: 5 }],
      ['money', { kind: 'refund' }],
      ['money', { kind: undefined }],
      ['money', { description: undefined }],
      ['money', { category: 5 }],
      ['money', { occurred_at: 'lunch time' }],
      ['money', { occurred_at: undefined }],
      ['categories', { name: undefined }],
      ['categories', { kind: 'other' }],
      ['habits', { name: undefined }],
      ['habits', { start_date: '2026-12-5' }],
      ['habits', { end_date: 'later' }],
      ['habits', { start_date: undefined }],
      ['habit_logs', { habit_id: undefined }],
      ['habit_logs', { habit_id: 5 }],
      ['habit_logs', { date: '2026-12-06T08:00:00Z' }],
      ['habit_logs', { date: '2026-02-31' }],
      ['habit_logs', { done: 1 }],
    ]
    it.each(bad)('rejects a %s row with %j', (table, change) => {
      const file = fresh()
      Object.assign(file.data[table][0], change)
      expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
    })

    it('accepts optional and nullable values', () => {
      const file = fresh()
      file.data.notes[0].title = null
      file.data.habits[0].start_date = null
      file.data.habits[0].end_date = '2026-12-31'
      file.data.money[0].kind = 'income'
      expect(() => validateFile(file)).not.toThrow()
    })
  })

  describe('money rows', () => {
    const bad = [
      ['a float amount', { amount_minor: 100.5 }],
      ['a zero amount', { amount_minor: 0 }],
      ['a negative amount', { amount_minor: -5 }],
      ['a string amount', { amount_minor: '100' }],
      ['an unsafe amount', { amount_minor: 2 ** 60 }],
      ['a missing amount', { amount_minor: undefined }],
      ['an unknown currency', { currency: 'XXX' }],
      ['a missing currency', { currency: undefined }],
    ]
    it.each(bad)('rejects %s', (_name, change) => {
      const file = fresh()
      Object.assign(file.data.money[0], change)
      expect(reasonOf(() => validateFile(file))).toEqual(['invalid_entry', INVALID])
    })
  })

  it.each([
    [{ amount_minor: 0 }, 'money[0].amount_minor'],
    [{ currency: 'XXX' }, 'money[0].currency'],
  ])('names where the problem is for %j', (change, where) => {
    expect.assertions(1)
    const file = fresh()
    Object.assign(file.data.money[0], change)
    try {
      validateFile(file)
    } catch (e) {
      expect(e.where).toBe(where)
    }
  })
})

describe('checkMoney (shared with repo)', () => {
  it('passes a good row', () => {
    expect(() => checkMoney({ amount_minor: 100, currency: 'BDT' })).not.toThrow()
  })

  it('uses the approved text for zero and for an unknown currency', () => {
    const run = (row) => {
      try {
        checkMoney(row)
      } catch (e) {
        expect(e).toBeInstanceOf(MoneyError)
        return [e.reason, e.message]
      }
    }
    expect(run({ amount_minor: 0, currency: 'BDT' })).toEqual(['zero', 'The amount must be more than zero.'])
    expect(run({ amount_minor: -5, currency: 'BDT' })).toEqual(['zero', 'The amount must be more than zero.'])
    expect(run({ amount_minor: 100, currency: 'XXX' })).toEqual(['currency', 'This currency is not supported.'])
  })

  it.each([[100.5], ['100'], [undefined], [2 ** 60]])('throws on a non-whole amount %j (developer error)', (amount) => {
    expect(() => checkMoney({ amount_minor: amount, currency: 'BDT' })).toThrow()
  })
})
