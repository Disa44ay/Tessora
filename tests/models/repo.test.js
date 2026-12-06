import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../src/models/schema.js'
import { add, list, softDelete, update } from '../../src/models/repo.js'

const SAMPLES = {
  tasks: { title: 'Pay rent', due: '2026-12-10T09:00:00Z', done: false },
  notes: { title: 'Idea', body: 'text' },
  money: { kind: 'expense', amount_minor: 10050, currency: 'BDT', description: 'lunch', category: 'food', occurred_at: '2026-12-06T10:00:00Z' },
  categories: { name: 'pets', kind: 'expense' },
  habits: { name: 'gym', start_date: null, end_date: null },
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
    vi.setSystemTime(new Date('2026-12-06T11:00:00Z'))
    const changed = await update(table, row.id, PATCHES[table])
    expect(changed).toMatchObject(PATCHES[table])
    expect(changed.created_at).toBe(row.created_at)
    expect(changed.updated_at).toBe('2026-12-06T11:00:00.000Z')
  })

  it('softDelete keeps the row, sets deleted_at and updated_at', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'))
    const row = await add(table, SAMPLES[table])
    vi.setSystemTime(new Date('2026-12-06T11:00:00Z'))
    await softDelete(table, row.id)
    const stored = await db[table].get(row.id)
    expect(stored.deleted_at).toBe('2026-12-06T11:00:00.000Z')
    expect(stored.updated_at).toBe('2026-12-06T11:00:00.000Z')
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
  it.each(['meta', 'undo_log', 'snapshots', 'nope'])('table %s', async (table) => {
    await expect(add(table, {})).rejects.toThrow()
    await expect(list(table)).rejects.toThrow()
  })

  it.each(['id', 'created_at', 'updated_at', 'deleted_at'])('base field %s in fields or patch', async (field) => {
    await expect(add('notes', { body: 'x', [field]: 'y' })).rejects.toThrow()
    const row = await add('notes', { body: 'x' })
    await expect(update('notes', row.id, { [field]: 'y' })).rejects.toThrow()
  })

  it('update or softDelete of a missing row', async () => {
    await expect(update('notes', 'nope', { body: 'x' })).rejects.toThrow()
    await expect(softDelete('notes', 'nope')).rejects.toThrow()
  })

  it('update or softDelete of an already deleted row', async () => {
    const row = await add('notes', { body: 'x' })
    await softDelete('notes', row.id)
    await expect(update('notes', row.id, { body: 'y' })).rejects.toThrow()
    await expect(softDelete('notes', row.id)).rejects.toThrow()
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
})

describe('failed writes leave no undo entry', () => {
  it('on a bad add, update or delete', async () => {
    await expect(add('money', { ...SAMPLES.money, amount_minor: 1.5 })).rejects.toThrow()
    await expect(update('notes', 'nope', { body: 'x' })).rejects.toThrow()
    await expect(softDelete('notes', 'nope')).rejects.toThrow()
    expect(await db.undo_log.count()).toBe(0)
  })

  it('each good write adds one entry', async () => {
    const row = await add('notes', { body: 'x' })
    await update('notes', row.id, { body: 'y' })
    await softDelete('notes', row.id)
    expect(await db.undo_log.count()).toBe(3)
  })
})
