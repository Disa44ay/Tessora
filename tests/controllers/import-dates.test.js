import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportAll } from '../../src/controllers/export.js'
import { loadMonth } from '../../src/controllers/habits.js'
import { importFile, joinExisting } from '../../src/controllers/import.js'
import { db } from '../../src/models/schema.js'

// D70 as changed (user, 2026-12-26): when two copies of a habit meet, the habit keeps the earliest start date.
// There is no end date any more, so end dates are not combined. The winner of the other fields is still the newest edit (D39).
// Only habits that were already on this device count as changed.
const T = (d, h = 8) => `2026-11-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`
const D = (d) => `2026-12-${String(d).padStart(2, '0')}`
const habit = (id, name, created, start, updated = created, extra = {}) => ({ id, name, start_date: D(start), created_at: T(created), updated_at: T(updated), deleted_at: null, ...extra })
const tick = (id, habitId, date, created) => ({ id, habit_id: habitId, date: D(date), done: true, created_at: T(created), updated_at: T(created), deleted_at: null })
const fileOf = (data) => JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(28), settings: { country: 'Bangladesh', currency: 'BDT' }, data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [], ...data } })
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const walk = async () => (await db.habits.toArray()).find((h) => h.deleted_at === null)
beforeEach(wipe)

describe('one habit on two devices: earliest start', () => {
  it('the incoming copy wins with a later start: the row keeps the earlier start the device had, counts as updated, and says nothing', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 2)) // this device: starts on 5, edited on day 2
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 10, 3)] })) // the file: starts on 10, edited later
    expect(out).toMatchObject({ added: 0, updated: 1, removed: 0, unchanged: 0, datesChanged: [] })
    const row = await walk()
    expect(row.start_date).toBe(D(5))
    expect(row.updated_at > T(3)).toBe(true) // a changed start is a new edit, so the other device takes it
  })

  it('the local copy wins and the incoming start is earlier: the row takes it, counts as updated and is reported (D56)', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 10, 5))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 5, 2)] }))
    expect(out).toMatchObject({ updated: 1, unchanged: 0 })
    const row = await walk()
    expect(row.start_date).toBe(D(5))
    expect(row.updated_at > T(5)).toBe(true)
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: D(5) }])
  })

  it('the local copy wins and already starts first: unchanged, no new edit, no message', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 5))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 8, 2)] }))
    expect(out).toMatchObject({ updated: 0, unchanged: 1, datesChanged: [] })
    expect((await walk()).updated_at).toBe(T(5))
  })

  it('equal update times stay as they are, even with different starts (D45)', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 2))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 10, 2)] }))
    expect(out).toMatchObject({ updated: 0, unchanged: 1, datesChanged: [] })
    expect((await walk()).start_date).toBe(D(5))
  })

  it('a habit that is new on this device is added as it is and is not reported as changed', async () => {
    const out = await importFile(fileOf({ habits: [habit('h9', 'Read', 1, 3)] }))
    expect(out).toMatchObject({ added: 1, datesChanged: [] })
  })
})

describe('the two devices agree after exchanging files', () => {
  it('PC starts on 5, phone on 10: both start on 5, the phone is told, and a repeat changes nothing', async () => {
    // step 1: the PC (5, edited day 1) imports the phone's file (10, edited day 2): it keeps 5, which it had, so nothing to tell
    await db.habits.put(habit('h1', 'Walk', 1, 5, 1))
    const phoneRow = habit('h1', 'Walk', 1, 10, 2)
    const first = await importFile(fileOf({ habits: [phoneRow] }))
    expect(first.datesChanged).toEqual([])
    const pcFile = JSON.stringify(await exportAll())
    // step 2: the phone imports the PC's file: it moves to 5 and is told
    await wipe()
    await db.habits.put(phoneRow)
    const second = await importFile(pcFile)
    expect(second.datesChanged).toEqual([{ name: 'Walk', start_date: D(5) }])
    const phoneFile = JSON.stringify(await exportAll())
    expect(JSON.parse(phoneFile).data.habits[0].updated_at).toBe(JSON.parse(pcFile).data.habits[0].updated_at)
    // step 3: the PC imports the phone's file again: nothing changes and there is no message
    await wipe()
    await importFile(pcFile)
    const third = await importFile(phoneFile)
    expect(third).toMatchObject({ added: 0, updated: 0, removed: 0, datesChanged: [] })
  })

  it('both devices import the other one’s old file at the same time and still end up the same', async () => {
    const pcRow = habit('h1', 'Walk', 1, 5, 1)
    const phoneRow = habit('h1', 'Walk', 1, 10, 2)
    const pcOld = fileOf({ habits: [pcRow] })
    const phoneOld = fileOf({ habits: [phoneRow] })
    await db.habits.put(pcRow)
    await importFile(phoneOld)
    const pcNew = JSON.stringify(await exportAll())
    await wipe()
    await db.habits.put(phoneRow)
    await importFile(pcOld)
    const phoneNew = JSON.stringify(await exportAll())
    // the next exchange
    await wipe()
    await importFile(pcNew)
    const onPc = await importFile(phoneNew)
    const pcRowNow = await walk()
    await wipe()
    await importFile(phoneNew)
    const onPhone = await importFile(pcNew)
    const phoneRowNow = await walk()
    expect(pcRowNow.start_date).toBe(D(5))
    expect(phoneRowNow.start_date).toBe(D(5))
    expect(onPc.datesChanged).toEqual([])
    expect(onPhone.datesChanged).toEqual([])
  })
})

describe('same-name habits joined: the kept habit takes the earliest start (D67, D70)', () => {
  const seed = async () => {
    await db.habits.bulkAdd([habit('h-pc', 'Walk', 1, 10), habit('h-ph', 'walk', 4, 5)])
    await db.habit_logs.bulkAdd([tick('t-pc', 'h-pc', 12, 2), tick('t-ph', 'h-ph', 7, 5)])
  }
  it('moves the kept habit to the earlier start, and the moved tick on day 7 now counts', async () => {
    await seed()
    const out = await joinExisting()
    expect(out).toEqual({ joined: 1, datesChanged: [{ name: 'Walk', start_date: D(5) }] })
    const kept = await walk()
    expect([kept.id, kept.start_date]).toEqual(['h-pc', D(5)])
    const month = await loadMonth(2026, 12)
    expect([...month.ticks.get('h-pc')].sort()).toEqual([D(12), D(7)].sort())
  })
  it('a second run writes nothing and reports nothing', async () => {
    await seed()
    await joinExisting()
    const before = JSON.stringify(await db.habits.toArray())
    expect(await joinExisting()).toEqual({ joined: 0, datesChanged: [] })
    expect(JSON.stringify(await db.habits.toArray())).toBe(before)
  })
  it('an import that joins habits reports the earlier start of the kept habit', async () => {
    await db.habits.put(habit('h-pc', 'Walk', 1, 10))
    const out = await importFile(fileOf({ habits: [habit('h-ph', 'walk', 4, 5)] }))
    expect(out.joined).toBe(1)
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: D(5) }])
  })
})
