import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { exportAll } from '../../src/controllers/export.js'
import { importFile } from '../../src/controllers/import.js'
import { takeSnapshot } from '../../src/controllers/snapshot.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { add, list, softDelete, update } from '../../src/models/repo.js'
import { db, USER_TABLES } from '../../src/models/schema.js'

const T = (day) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`
const note = (n, { updated = n, deleted = null, body = `note ${n}`, id = `id-${n}` } = {}) => ({
  id,
  created_at: T(n),
  updated_at: T(updated),
  deleted_at: deleted ? T(deleted) : null,
  body,
})
const fileOf = (notes, extra = {}) =>
  JSON.stringify({
    app: 'tessora',
    schema_version: 1,
    exported_at: T(20),
    settings: { country: null, currency: null },
    data: { tasks: [], notes, money: [], categories: [], habits: [], habit_logs: [] },
    ...extra,
  })
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const records = async () => {
  const out = {}
  for (const t of USER_TABLES) out[t] = (await db[t].toArray()).sort((a, b) => a.id.localeCompare(b.id))
  return out
}

beforeEach(async () => {
  vi.restoreAllMocks()
  await wipe()
})

describe('merge', () => {
  it('copies a file into an empty app as it is', async () => {
    const rows = [note(1), note(2, { deleted: 3, updated: 3 })]
    const out = await importFile(fileOf(rows))
    expect(await db.notes.toArray()).toEqual(rows)
    expect(out).toEqual({ added: 1, updated: 0, removed: 0, unchanged: 1, keptBoth: 0, joined: 0, datesChanged: [], settingsKept: false })
  })

  it('keeps the newer local copy over an older file copy', async () => {
    await db.notes.add(note(1, { updated: 5, body: 'local' }))
    const out = await importFile(fileOf([note(1, { updated: 2, body: 'old' })]))
    expect((await db.notes.toArray()).map((r) => r.body)).toEqual(['local'])
    expect(out.unchanged).toBe(1)
  })

  it('takes a newer edit from the file', async () => {
    await db.notes.add(note(1))
    const out = await importFile(fileOf([note(1, { updated: 4, body: 'newer' })]))
    expect((await db.notes.toArray()).map((r) => r.body)).toEqual(['newer'])
    expect(out.updated).toBe(1)
  })

  it('keeps the row as it is when updated_at is equal (D45)', async () => {
    await db.notes.add(note(1, { body: 'local' }))
    const out = await importFile(fileOf([note(1, { body: 'other' })]))
    expect((await db.notes.toArray())[0].body).toBe('local')
    expect(out.unchanged).toBe(1)
  })

  it('lets a newer delete beat an older edit', async () => {
    await db.notes.add(note(1, { updated: 3 }))
    const out = await importFile(fileOf([note(1, { updated: 4, deleted: 4 })]))
    expect(await list('notes')).toEqual([])
    expect(await db.notes.count()).toBe(1)
    expect(out.removed).toBe(1)
  })

  it('lets a newer edit beat an older delete', async () => {
    await db.notes.add(note(1, { updated: 3, deleted: 3 }))
    const out = await importFile(fileOf([note(1, { updated: 4, body: 'back' })]))
    expect((await list('notes')).map((r) => r.body)).toEqual(['back'])
    expect(out.updated).toBe(1)
  })

  it('leaves one row per created_at, even when the ids differ', async () => {
    await db.notes.add(note(1, { id: 'old-id' }))
    await importFile(fileOf([note(1, { id: 'new-id', updated: 4 })]))
    expect((await db.notes.toArray()).map((r) => r.id)).toEqual(['new-id'])
  })

  it('keeps local entries the file does not have', async () => {
    await db.notes.add(note(2))
    await importFile(fileOf([note(1)]))
    expect(await db.notes.count()).toBe(2)
  })

  it('rejects a file whose id belongs to a different local entry', async () => {
    await db.notes.add(note(1, { id: 'same' }))
    await expect(importFile(fileOf([note(2, { id: 'same' })]))).rejects.toThrow(
      'This file has an invalid entry, so nothing was imported.',
    )
    expect((await db.notes.toArray())[0].created_at).toBe(T(1))
  })
})

describe('settings', () => {
  const settings = { country: 'Japan', currency: 'JPY' }

  it('are applied on a device with none', async () => {
    const out = await importFile(fileOf([], { settings }))
    expect([await getMeta('country'), await getMeta('currency')]).toEqual(['Japan', 'JPY'])
    expect(out.settingsKept).toBe(false)
  })

  it('are not applied over the device settings', async () => {
    await setMeta('country', 'Bangladesh')
    await setMeta('currency', 'BDT')
    const out = await importFile(fileOf([], { settings }))
    expect(await getMeta('currency')).toBe('BDT')
    expect(out.settingsKept).toBe(true)
  })

  it('report nothing kept when the file has none or the same', async () => {
    await setMeta('country', 'Japan')
    await setMeta('currency', 'JPY')
    expect((await importFile(fileOf([], { settings }))).settingsKept).toBe(false)
    expect((await importFile(fileOf([]))).settingsKept).toBe(false)
  })
})

describe('nothing changes when an import cannot finish', () => {
  it.each([
    ['a wrong app', fileOf([note(2)], { app: 'other' })],
    ['a bad row', fileOf([note(2), { ...note(3), body: 5 }])],
    ['broken JSON', '{'],
  ])('%s', async (_name, text) => {
    await db.notes.add(note(1))
    await expect(importFile(text)).rejects.toThrow()
    expect(await db.notes.toArray()).toEqual([note(1)])
    expect(await db.snapshots.count()).toBe(0)
  })

  it('rolls back every table when a write fails midway', async () => {
    await db.notes.add(note(1))
    vi.spyOn(db.habits, 'bulkPut').mockRejectedValue(new Error('disk'))
    await expect(importFile(fileOf([note(2)]))).rejects.toThrow('disk')
    expect(await db.notes.toArray()).toEqual([note(1)])
  })

  it('says when the device is out of space', async () => {
    const full = new Error('quota')
    full.name = 'QuotaExceededError'
    vi.spyOn(db.snapshots, 'put').mockRejectedValue(full)
    await expect(importFile(fileOf([note(2)]))).rejects.toThrow('The device is out of space. Free some space and try again.')
    expect(await db.notes.count()).toBe(0)
  })
})

describe('snapshot before import', () => {
  it('holds the data from before the import', async () => {
    await db.notes.add(note(1))
    await importFile(fileOf([note(2)]))
    const [snap] = await db.snapshots.toArray()
    expect(snap.data.data.notes).toEqual([note(1)])
  })

  it('keeps one per local day, the newest', async () => {
    await takeSnapshot(new Date(2026, 11, 8, 9))
    await db.notes.add(note(1))
    await takeSnapshot(new Date(2026, 11, 8, 18))
    const all = await db.snapshots.toArray()
    expect(all.map((s) => s.id)).toEqual(['2026-12-08'])
    expect(all[0].data.data.notes).toHaveLength(1)
  })

  it('drops the oldest at the 8th day', async () => {
    for (let day = 1; day <= 8; day++) await takeSnapshot(new Date(2026, 11, day, 9))
    expect((await db.snapshots.toCollection().primaryKeys()).sort()[0]).toBe('2026-12-02')
    expect(await db.snapshots.count()).toBe(7)
  })
})

describe('round trips', () => {
  async function fill(label) {
    await add('tasks', { title: label, due: '2026-12-10T09:00:00Z', done: false })
    const n = await add('notes', { body: label })
    await add('money', { kind: 'expense', amount_minor: 100, currency: 'BDT', description: '', category: 'others', occurred_at: '2026-12-06T10:00:00Z' })
    await add('categories', { name: label, kind: 'expense' })
    const h = await add('habits', { name: label, start_date: '2026-01-01', end_date: '2027-12-31' })
    await add('habit_logs', { habit_id: h.id, date: '2026-12-06', done: true })
    return n
  }

  it('export, wipe, import restores every record', async () => {
    const n = await fill('a')
    await update('notes', n.id, { body: 'edited' })
    await softDelete('notes', n.id)
    const before = await records()
    const text = JSON.stringify(await exportAll())
    await wipe()
    await importFile(text)
    expect(await records()).toEqual(before)
  })

  it('two devices end up with identical records, a soft-deleted one included', async () => {
    const gone = await fill('device A')
    await softDelete('notes', gone.id)
    const fromA = JSON.stringify(await exportAll())
    await wipe()
    await new Promise((r) => setTimeout(r, 5))
    await fill('device B')
    await importFile(fromA)
    const onB = await records()
    expect(onB.notes).toHaveLength(2)
    const fromB = JSON.stringify(await exportAll())
    await wipe()
    await importFile(fromA)
    await importFile(fromB)
    expect(await records()).toEqual(onB)
  })
})

// Answer 6 (user, 2026-12-24): when a merge replaces a habit by another with the same creation time, its ticks move to the habit that is kept.
describe('a replaced habit’s ticks move to the kept habit', () => {
  const habit = (id, updated, name = 'walk') => ({ id, created_at: T(1), updated_at: T(updated), deleted_at: null, name, start_date: '2026-01-01', end_date: '2026-12-31' })
  const tick = (id, habit_id, date, updated = 2, done = true) => ({ id, created_at: T(3), updated_at: T(updated), deleted_at: null, habit_id, date, done })
  const habitFile = (habits, habit_logs = []) =>
    JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(20), settings: { country: null, currency: null }, data: { tasks: [], notes: [], money: [], categories: [], habits, habit_logs } })

  it('re-points the ticks, so none is left without a habit and a backup keeps them', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.put(tick('t1', 'old-id', '2026-12-01'))
    await importFile(habitFile([habit('new-id', 9)]))
    expect((await db.habits.toArray()).map((h) => h.id)).toEqual(['new-id'])
    const [t] = await db.habit_logs.toArray()
    expect(t).toMatchObject({ id: 't1', habit_id: 'new-id' })
    expect(t.updated_at > T(2)).toBe(true)
    expect((await exportAll()).data.habit_logs.map((l) => l.id)).toEqual(['t1'])
  })

  it('keeps the newer tick when both habits have one on the same day, and soft deletes the other', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.put(tick('mine', 'old-id', '2026-12-01', 5, false))
    await importFile(habitFile([habit('new-id', 9)], [{ ...tick('theirs', 'new-id', '2026-12-01', 8, true), created_at: T(4) }]))
    const live = (await db.habit_logs.toArray()).filter((l) => l.deleted_at === null)
    expect(live.map((l) => l.id)).toEqual(['theirs'])
    expect((await db.habit_logs.get('mine')).habit_id).toBe('new-id')
  })

  it('re-points the ticks of a losing incoming habit to the habit the device keeps, newer or equal', async () => {
    for (const incomingUpdated of [2, 9]) {
      await Promise.all(db.tables.map((t) => t.clear()))
      await db.habits.put(habit('old-id', 9))
      await importFile(habitFile([habit('new-id', incomingUpdated)], [tick('t1', 'new-id', '2026-12-01')]))
      expect((await db.habits.toArray()).map((h) => h.id)).toEqual(['old-id'])
      expect((await db.habit_logs.toArray()).map((l) => l.habit_id)).toEqual(['old-id'])
    }
  })

  it('keeps one live tick per day when the replaced habit had two on the same day', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.bulkPut([{ ...tick('t1', 'old-id', '2026-12-01', 6), created_at: T(5) }, { ...tick('t2', 'old-id', '2026-12-01', 7), created_at: T(6) }])
    await importFile(habitFile([habit('new-id', 9)]))
    const live = (await db.habit_logs.toArray()).filter((l) => l.deleted_at === null)
    expect(live.map((l) => l.id)).toEqual(['t2'])
  })

  it('keeps the moved tick when it is the newer one (D39)', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.put(tick('mine', 'old-id', '2026-12-01', 9, false))
    await importFile(habitFile([habit('new-id', 9)], [{ ...tick('theirs', 'new-id', '2026-12-01', 4, true), created_at: T(4) }]))
    expect((await db.habit_logs.toArray()).filter((l) => l.deleted_at === null).map((l) => l.id)).toEqual(['mine'])
  })

  it('on a tie in update time keeps the tick created later (D39)', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.put({ ...tick('mine', 'old-id', '2026-12-01', 5, false), created_at: T(3) })
    await importFile(habitFile([habit('new-id', 9)], [{ ...tick('theirs', 'new-id', '2026-12-01', 5, true), created_at: T(4) }]))
    expect((await db.habit_logs.toArray()).filter((l) => l.deleted_at === null).map((l) => l.id)).toEqual(['theirs'])
  })

  it('soft deletes the ticks that move onto a habit that is deleted (answer 2)', async () => {
    await db.habits.put(habit('old-id', 2))
    await db.habit_logs.put(tick('t1', 'old-id', '2026-12-01'))
    await importFile(habitFile([{ ...habit('new-id', 9), deleted_at: T(9) }]))
    const [t] = await db.habit_logs.toArray()
    expect(t).toMatchObject({ habit_id: 'new-id' })
    expect(t.deleted_at).not.toBeNull()
  })

  it('keeps the ticks of a deleted habit deleted when they move to the live habit that is kept (answer 3)', async () => {
    await db.habits.put({ ...habit('old-id', 2), deleted_at: T(2) })
    await db.habit_logs.put(tick('t1', 'old-id', '2026-12-01'))
    await importFile(habitFile([habit('new-id', 9)]))
    const [t] = await db.habit_logs.toArray()
    expect(t).toMatchObject({ habit_id: 'new-id' })
    expect(t.deleted_at).not.toBeNull()
  })

  it('moves the file’s ticks to the device’s habit when the device’s habit wins and its dates are widened (answer 6)', async () => {
    await db.habits.put({ ...habit('l', 9), start_date: '2026-02-01' })
    await importFile(habitFile([habit('f', 2)], [tick('t1', 'f', '2026-01-02')])) // the file's habit starts earlier, so the dates widen
    expect((await db.habits.toArray()).map((h) => h.id)).toEqual(['l'])
    expect((await db.habit_logs.toArray()).map((l) => l.habit_id)).toEqual(['l'])
  })
})
