import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../src/models/schema.js'
import { add, list, softDelete, update } from '../../src/models/repo.js'

const SAMPLES = {
  tasks: { title: 'Pay rent', due: '2026-12-10T09:00:00Z', done: false },
  notes: { title: 'Idea', body: 'text' },
  money: { kind: 'expense', amount_minor: 10050, currency: 'BDT', description: 'lunch', category: 'food', occurred_at: '2026-12-06T10:00:00Z' },
  categories: { name: 'pets', kind: 'expense' },
  habits: { name: 'gym', start_date: '2026-01-01', end_date: '2027-12-31' },
  habit_logs: { habit_id: 'h1', date: '2026-12-06', done: true },
}
const PATCHES = {
  tasks: { title: 'Pay rent today' },
  notes: { body: 'changed' },
  money: { description: 'dinner' },
  categories: { name: 'vet' },
  habits: { name: 'run' },
  habit_logs: { done: false },
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => {
  vi.useRealTimers()
})

describe.each(Object.keys(SAMPLES))('repo on %s', (table) => {
  it('add sets the four base fields', async () => {
    const row = await add(table, SAMPLES[table])
    expect(row.id).toMatch(/^[0-9a-f-]{36}$/)
    expect(row.created_at).toBe(row.updated_at)
    expect(row.deleted_at).toBeNull()
    expect(row).toMatchObject(SAMPLES[table])
    expect(await db[table].get(row.id)).toEqual(row)
  })

  it('update changes the field and updated_at, not created_at', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'))
    const row = await add(table, SAMPLES[table])
    const later = new Date(Date.parse(row.created_at) + 3_600_000)
    vi.setSystemTime(later)
    const changed = await update(table, row.id, PATCHES[table])
    expect(changed).toMatchObject(PATCHES[table])
    expect(changed.created_at).toBe(row.created_at)
    expect(changed.updated_at).toBe(later.toISOString())
  })

  it('softDelete keeps the row, sets deleted_at and updated_at', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'))
    const row = await add(table, SAMPLES[table])
    const later = new Date(Date.parse(row.created_at) + 3_600_000)
    vi.setSystemTime(later)
    await softDelete(table, row.id)
    const stored = await db[table].get(row.id)
    expect(stored.deleted_at).toBe(later.toISOString())
    expect(stored.updated_at).toBe(later.toISOString())
  })
})

describe('list', () => {
  it('hides soft-deleted rows by default and shows them on request', async () => {
    const a = await add('notes', { body: 'a' })
    const b = await add('notes', { body: 'b' })
    await softDelete('notes', a.id)
    expect((await list('notes')).map((r) => r.id)).toEqual([b.id])
    expect((await list('notes', undefined, { includeDeleted: true })).map((r) => r.id).sort()).toEqual([a.id, b.id].sort())
  })

  it('filters with a function', async () => {
    await add('notes', { body: 'a' })
    const b = await add('notes', { body: 'b' })
    expect((await list('notes', (r) => r.body === 'b')).map((r) => r.id)).toEqual([b.id])
  })

  it('keeps rows after the database is closed and reopened', async () => {
    const row = await add('notes', { body: 'kept' })
    db.close()
    await db.open()
    expect(await list('notes')).toEqual([row])
  })
})

describe('repo refuses bad calls', () => {
  it.each(['meta', 'snapshots', 'nope'])('table %s', async (table) => {
    await expect(add(table, {})).rejects.toThrow()
    await expect(list(table)).rejects.toThrow()
  })

  it.each(['id', 'created_at', 'updated_at', 'deleted_at'])('base field %s in fields or patch', async (field) => {
    await expect(add('notes', { body: 'x', [field]: 'y' })).rejects.toThrow()
    const row = await add('notes', { body: 'x' })
    await expect(update('notes', row.id, { [field]: 'y' })).rejects.toThrow()
  })

  it('update or softDelete of a missing row', async () => {
    await expect(update('notes', 'nope', { body: 'x' })).rejects.toThrow('This entry no longer exists.')
    await expect(softDelete('notes', 'nope')).rejects.toThrow('This entry no longer exists.')
  })

  it('update or softDelete of an already deleted row', async () => {
    const row = await add('notes', { body: 'x' })
    await softDelete('notes', row.id)
    await expect(update('notes', row.id, { body: 'y' })).rejects.toThrow('This entry no longer exists.')
    await expect(softDelete('notes', row.id)).rejects.toThrow('This entry no longer exists.')
  })
})

describe('money guard', () => {
  const bad = [
    ['a float', { amount_minor: 100.5 }],
    ['zero', { amount_minor: 0 }],
    ['negative', { amount_minor: -5 }],
    ['a string', { amount_minor: '100' }],
    ['a missing amount', { amount_minor: undefined }],
    ['an unknown currency', { currency: 'XXX' }],
    ['a missing currency', { currency: undefined }],
  ]
  it.each(bad)('add rejects %s', async (_name, change) => {
    await expect(add('money', { ...SAMPLES.money, ...change })).rejects.toThrow()
    expect(await db.money.count()).toBe(0)
  })

  it.each(bad.slice(0, 3).concat([bad[5]]))('update rejects %s', async (_name, change) => {
    const row = await add('money', SAMPLES.money)
    await expect(update('money', row.id, change)).rejects.toThrow()
    expect(await db.money.get(row.id)).toEqual(row)
  })

  it('uses the approved text for a zero amount and an unknown currency', async () => {
    await expect(add('money', { ...SAMPLES.money, amount_minor: 0 })).rejects.toThrow('The amount must be more than zero.')
    await expect(add('money', { ...SAMPLES.money, currency: 'XXX' })).rejects.toThrow('This currency is not supported.')
  })
})

describe('save refuses an incomplete entry and says why', () => {
  const cases = [
    ['tasks', { title: undefined }, 'Could not save: the title is missing.'],
    ['tasks', { title: '   ' }, 'Could not save: the title is missing.'],
    ['tasks', { title: 5 }, 'Could not save: the title is not valid.'],
    ['tasks', { due: undefined }, 'Could not save: the due time is missing.'],
    ['tasks', { due: 'soon' }, 'Could not save: the due time is not valid.'],
    ['tasks', { done: undefined }, 'Could not save: the done mark is missing.'],
    ['notes', { body: '' }, 'Could not save: the text is missing.'],
    ['money', { amount_minor: undefined }, 'Type an amount.'],
    ['money', { kind: 'loan' }, 'Could not save: the type is not valid.'],
    ['money', { category: '' }, 'Could not save: the category is missing.'],
    ['money', { description: undefined }, 'Could not save: the description is missing.'],
    ['money', { occurred_at: 'x' }, 'Could not save: the date is not valid.'],
    ['categories', { name: '' }, 'Could not save: the name is missing.'],
    ['habits', { name: undefined }, 'Could not save: the name is missing.'],
    ['habits', { start_date: '5 Dec' }, 'Could not save: the start date is not valid.'],
    ['habits', { end_date: 'x' }, 'Could not save: the end date is not valid.'],
    ['habit_logs', { habit_id: '' }, 'Could not save: the habit is missing.'],
    ['habit_logs', { date: 'x' }, 'Could not save: the date is not valid.'],
  ]

  it.each(cases)('add on %s with %j', async (table, change, message) => {
    await expect(add(table, { ...SAMPLES[table], ...change })).rejects.toThrow(message)
    expect(await db[table].count()).toBe(0)
  })

  it.each(cases)('update on %s with %j leaves the row alone', async (table, change, message) => {
    const row = await add(table, SAMPLES[table])
    await expect(update(table, row.id, change)).rejects.toThrow(message)
    expect(await db[table].get(row.id)).toEqual(row)
  })

  it('allows an empty money description and a note with no title', async () => {
    await expect(add('money', { ...SAMPLES.money, description: '' })).resolves.toBeTruthy()
    await expect(add('notes', { body: 'x' })).resolves.toBeTruthy()
  })

  it('can still delete an entry that would not pass the check', async () => {
    const stamp = '2026-12-01T00:00:00.000Z'
    await db.notes.add({ id: 'old', body: '', created_at: stamp, updated_at: stamp, deleted_at: null })
    await expect(softDelete('notes', 'old')).resolves.toBeUndefined()
  })
})

describe('save refuses a field the table does not have', () => {
  it('on add and on update', async () => {
    await expect(add('notes', { body: 'x', titel: 'typo' })).rejects.toThrow('Unknown field: titel')
    const row = await add('notes', { body: 'x' })
    await expect(update('notes', row.id, { bodyy: 'typo' })).rejects.toThrow('Unknown field: bodyy')
    expect(await db.notes.count()).toBe(1)
  })

  it('but can edit an entry that came from a file with extra fields', async () => {
    const stamp = '2026-12-01T00:00:00.000Z'
    await db.notes.add({ id: 'x', body: 'a', from_my_script: 1, created_at: stamp, updated_at: stamp, deleted_at: null })
    const row = await update('notes', 'x', { body: 'b' })
    expect(row.from_my_script).toBe(1)
  })
})

// D39 matches entries by created_at, and D53 refuses a file with two entries sharing one.
describe('add gives every entry its own creation time', () => {
  it('moves on by a millisecond when the clock has not moved', async () => {
    vi.spyOn(Date, 'now').mockReturnValue(1_000_000_000_000)
    const rows = []
    for (let i = 0; i < 3; i++) rows.push(await add('notes', { body: `n${i}` }))
    const times = rows.map((r) => r.created_at)
    expect(new Set(times).size).toBe(3)
    expect([...times].sort()).toEqual(times)
    expect(rows.every((r) => r.updated_at === r.created_at)).toBe(true)
  })
})
