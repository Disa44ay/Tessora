import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { db } from '../../src/models/schema.js'
import { add, list, softDelete, update } from '../../src/models/repo.js'
import { undo } from '../../src/models/undo.js'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => {
  vi.useRealTimers()
})

describe('undo', () => {
  it('returns false when there is nothing to undo', async () => {
    expect(await undo()).toBe(false)
  })

  it('undoes an add by soft-deleting the row, never hard-deleting it', async () => {
    const row = await add('notes', { body: 'x' })
    expect(await undo()).toBe(true)
    expect(await list('notes')).toEqual([])
    expect((await db.notes.get(row.id)).deleted_at).not.toBeNull()
  })

  it('undoes an edit by restoring the old fields', async () => {
    const row = await add('money', { kind: 'expense', amount_minor: 100, currency: 'BDT', description: 'a', category: 'food', occurred_at: 'x' })
    await update('money', row.id, { amount_minor: 999, description: 'b' })
    expect(await undo()).toBe(true)
    expect(await db.money.get(row.id)).toMatchObject({ amount_minor: 100, description: 'a', deleted_at: null })
  })

  it('undoes a soft delete by clearing deleted_at', async () => {
    const row = await add('notes', { body: 'x' })
    await softDelete('notes', row.id)
    expect(await undo()).toBe(true)
    expect((await list('notes')).map((r) => r.id)).toEqual([row.id])
  })

  it('reverses several operations, newest first', async () => {
    const row = await add('notes', { body: 'one' })
    await update('notes', row.id, { body: 'two' })
    await softDelete('notes', row.id)
    await undo()
    expect((await db.notes.get(row.id)).deleted_at).toBeNull()
    expect((await db.notes.get(row.id)).body).toBe('two')
    await undo()
    expect((await db.notes.get(row.id)).body).toBe('one')
    await undo()
    expect((await db.notes.get(row.id)).deleted_at).not.toBeNull()
    expect(await undo()).toBe(false)
  })

  it('stamps a later updated_at, so an import cannot bring the undone edit back', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-12-06T10:00:00Z'))
    const row = await add('notes', { body: 'one' })
    vi.setSystemTime(new Date('2026-12-06T11:00:00Z'))
    const edited = await update('notes', row.id, { body: 'two' })
    vi.setSystemTime(new Date('2026-12-06T12:00:00Z'))
    await undo()
    const restored = await db.notes.get(row.id)
    expect(restored.body).toBe('one')
    expect(restored.updated_at > edited.updated_at).toBe(true)
  })

  it('removes the log entry and adds none', async () => {
    await add('notes', { body: 'x' })
    await add('notes', { body: 'y' })
    await undo()
    expect(await db.undo_log.count()).toBe(1)
  })

  it('still works after the database is closed and reopened (a reload)', async () => {
    const row = await add('notes', { body: 'one' })
    await update('notes', row.id, { body: 'two' })
    db.close()
    await db.open()
    expect(await undo()).toBe(true)
    expect((await db.notes.get(row.id)).body).toBe('one')
  })
})
