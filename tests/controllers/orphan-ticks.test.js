import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { recoverFromFile, startFromFile } from '../../src/controllers/actions.js'
import { exportAll } from '../../src/controllers/export.js'
import { importFile } from '../../src/controllers/import.js'
import { list } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'

// An orphan tick is a tick whose habit is in neither the file nor this device (user, 2026-12-24).
const T = (day) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`
const base = (n, extra = {}) => ({ created_at: T(n), updated_at: T(n), deleted_at: null, ...extra })
const habit = (n, extra = {}) => base(n, { id: `h${n}`, name: `habit ${n}`, start_date: '2026-12-01', end_date: '2026-12-31', ...extra })
const tick = (n, habitId, extra = {}) => base(n, { id: `t${n}`, habit_id: habitId, date: `2026-12-${String(n).padStart(2, '0')}`, done: true, ...extra })
const note = (n) => base(n, { id: `n${n}`, body: `note ${n}` })
const fileOf = (data) =>
  JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(20), settings: { country: null, currency: null }, data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [], ...data } })
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const REFUSED = 'This file has an invalid entry, so nothing was imported.'

beforeEach(wipe)

describe('export leaves out orphan ticks (user, 2026-12-24)', () => {
  it('drops a tick whose habit is not on the device and keeps ticks of deleted habits', async () => {
    await db.habits.bulkPut([habit(1), habit(2, { deleted_at: T(5) })])
    await db.habit_logs.bulkPut([tick(1, 'h1'), tick(2, 'h2'), tick(3, 'gone')])
    const out = await exportAll()
    expect(out.data.habit_logs.map((l) => l.id).sort()).toEqual(['t1', 't2'])
    expect((await db.habit_logs.toArray()).length).toBe(3) // the device keeps its rows
  })
})

describe('Import File refuses orphan ticks (user, 2026-12-24)', () => {
  it('refuses a file with a tick of an unknown habit, names the tick, and changes nothing', async () => {
    const text = fileOf({ notes: [note(1)], habits: [habit(1)], habit_logs: [tick(1, 'h1'), tick(2, 'nobody')] })
    await expect(importFile(text)).rejects.toMatchObject({ name: 'ImportError', reason: 'invalid_entry', message: REFUSED, where: 'habit_logs[1].habit_id' })
    expect(await list('notes')).toEqual([])
  })
  it('accepts a tick whose habit is on the device, or deleted in the file', async () => {
    await db.habits.put(habit(1))
    await importFile(fileOf({ habits: [habit(2, { deleted_at: T(6) })], habit_logs: [tick(1, 'h1'), tick(2, 'h2')] }))
    expect((await db.habit_logs.toArray()).length).toBe(2)
  })
  it('offers recovery, and recovery restores the rest without refusing again', async () => {
    const text = fileOf({ notes: [note(1)], habits: [habit(1)], habit_logs: [tick(1, 'h1'), tick(2, 'nobody')] })
    expect(await startFromFile(text)).toEqual({ status: 'rejected', message: REFUSED, recoverable: true })
    const out = await recoverFromFile(text)
    expect(out.status).toBe('recovered')
    expect(out.message).toContain('Restored 3 entries. Skipped 1 damaged entry.')
    expect((await db.habit_logs.toArray()).map((l) => l.id)).toEqual(['t1'])
  })
})

describe('the folder paths accept such a file and skip the orphan ticks (default, 2026-12-24)', () => {
  it('imports the rest when lenient', async () => {
    const text = fileOf({ notes: [note(1)], habits: [habit(1)], habit_logs: [tick(1, 'h1'), tick(2, 'nobody')] })
    const out = await importFile(text, { lenient: true })
    expect(out.added).toBe(3)
    expect((await db.habit_logs.toArray()).map((l) => l.id)).toEqual(['t1'])
  })
})
