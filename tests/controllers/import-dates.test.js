import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportAll } from '../../src/controllers/export.js'
import { loadMonth } from '../../src/controllers/habits.js'
import { importFile, joinExisting } from '../../src/controllers/import.js'
import { db } from '../../src/models/schema.js'

// D70 (user, 2026-12-13): when two copies of a habit meet, the habit keeps the earliest start date and the latest end date.
// The winner of the other fields is still the newest edit (D39). Only habits that were already on this device count as changed.
const T = (d, h = 8) => `2026-11-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`
const D = (d) => `2026-12-${String(d).padStart(2, '0')}`
const habit = (id, name, created, start, end, updated = created, extra = {}) => ({ id, name, start_date: D(start), end_date: D(end), created_at: T(created), updated_at: T(updated), deleted_at: null, ...extra })
const tick = (id, habitId, date, created) => ({ id, habit_id: habitId, date: D(date), done: true, created_at: T(created), updated_at: T(created), deleted_at: null })
const fileOf = (data) => JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(28), settings: { country: 'Bangladesh', currency: 'BDT' }, data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [], ...data } })
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const walk = async () => (await db.habits.toArray()).find((h) => h.deleted_at === null)
beforeEach(wipe)

describe('one habit on two devices: earliest start, latest end', () => {
  it('the incoming copy wins with narrower dates: the row takes the widest dates and counts as updated', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 10, 25, 2)) // this device: 10 to 25, edited on day 2
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 5, 15, 3)] })) // the file: 5 to 15, edited later
    expect(out).toMatchObject({ added: 0, updated: 1, removed: 0, unchanged: 0 })
    const row = await walk()
    expect([row.start_date, row.end_date]).toEqual([D(5), D(25)])
    expect(row.updated_at > T(3)).toBe(true) // changed dates are a new edit, so the other device takes them
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: D(5), end_date: D(25) }])
  })

  it('the local copy wins and the incoming dates are wider: the row is widened and counts as updated (D56)', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 25, 5))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 1, 10, 2)] }))
    expect(out).toMatchObject({ updated: 1, unchanged: 0 })
    const row = await walk()
    expect([row.start_date, row.end_date]).toEqual([D(1), D(25)])
    expect(row.updated_at > T(5)).toBe(true)
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: D(1), end_date: D(25) }])
  })

  it('the local copy wins and already covers the incoming dates: unchanged, no new edit, no message', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 25, 5))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 8, 12, 2)] }))
    expect(out).toMatchObject({ updated: 0, unchanged: 1, datesChanged: [] })
    expect((await walk()).updated_at).toBe(T(5))
  })

  it('equal update times stay as they are, even with different dates (D45)', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 15, 2))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 10, 25, 2)] }))
    expect(out).toMatchObject({ updated: 0, unchanged: 1, datesChanged: [] })
    const row = await walk()
    expect([row.start_date, row.end_date]).toEqual([D(5), D(15)])
  })

  it('a newer delete still wins and its dates are not widened (D39)', async () => {
    await db.habits.put(habit('h1', 'Walk', 1, 5, 15, 1))
    const out = await importFile(fileOf({ habits: [habit('h1', 'Walk', 1, 1, 30, 3, { deleted_at: T(3) })] }))
    expect(out).toMatchObject({ removed: 1, datesChanged: [] })
    expect(await walk()).toBeUndefined()
  })

  it('a habit that is new on this device is added as it is and is not reported as changed', async () => {
    const out = await importFile(fileOf({ habits: [habit('h9', 'Read', 1, 3, 9)] }))
    expect(out).toMatchObject({ added: 1, datesChanged: [] })
  })
})

describe('the two devices agree after exchanging files', () => {
  it('PC 5-15, phone 10-25: both end at 5-25, the phone is told, and a repeat changes nothing', async () => {
    // step 1: the PC (5 to 15, edited day 1) imports the phone's file (10 to 25, edited day 2)
    await db.habits.put(habit('h1', 'Walk', 1, 5, 15, 1))
    const phoneRow = habit('h1', 'Walk', 1, 10, 25, 2)
    const first = await importFile(fileOf({ habits: [phoneRow] }))
    expect(first.datesChanged).toEqual([{ name: 'Walk', start_date: D(5), end_date: D(25) }])
    const pcFile = JSON.stringify(await exportAll())
    // step 2: the phone imports the PC's file: it widens to 5 to 25 and takes the PC's edit time, without a second bump
    await wipe()
    await db.habits.put(phoneRow)
    const second = await importFile(pcFile)
    expect(second.datesChanged).toEqual([{ name: 'Walk', start_date: D(5), end_date: D(25) }])
    const phoneFile = JSON.stringify(await exportAll())
    expect(JSON.parse(phoneFile).data.habits[0].updated_at).toBe(JSON.parse(pcFile).data.habits[0].updated_at)
    // step 3: the PC imports the phone's file again: nothing changes and there is no message
    await wipe()
    await importFile(pcFile)
    const third = await importFile(phoneFile)
    expect(third).toMatchObject({ added: 0, updated: 0, removed: 0, datesChanged: [] })
  })

  it('both devices import the other one’s old file at the same time and still end up the same', async () => {
    const pcRow = habit('h1', 'Walk', 1, 5, 15, 1)
    const phoneRow = habit('h1', 'Walk', 1, 10, 25, 2)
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
    expect([pcRowNow.start_date, pcRowNow.end_date]).toEqual([D(5), D(25)])
    expect([phoneRowNow.start_date, phoneRowNow.end_date]).toEqual([D(5), D(25)])
    expect(onPc.datesChanged).toEqual([])
    expect(onPhone.datesChanged).toEqual([])
  })
})

describe('same-name habits joined: the kept habit covers both ranges (D67, D70)', () => {
  const seed = async () => {
    await db.habits.bulkAdd([habit('h-pc', 'Walk', 1, 5, 15), habit('h-ph', 'walk', 4, 10, 25)])
    await db.habit_logs.bulkAdd([tick('t-pc', 'h-pc', 8, 2), tick('t-ph', 'h-ph', 20, 5)])
  }
  it('widens the kept habit, and the moved tick on day 20 now counts', async () => {
    await seed()
    const out = await joinExisting()
    expect(out).toEqual({ joined: 1, datesChanged: [{ name: 'Walk', start_date: D(5), end_date: D(25) }] })
    const kept = await walk()
    expect([kept.id, kept.start_date, kept.end_date]).toEqual(['h-pc', D(5), D(25)])
    const month = await loadMonth(2026, 12)
    expect([...month.ticks.get('h-pc')].sort()).toEqual([D(8), D(20)])
  })
  it('a second run writes nothing and reports nothing', async () => {
    await seed()
    await joinExisting()
    const before = JSON.stringify(await db.habits.toArray())
    expect(await joinExisting()).toEqual({ joined: 0, datesChanged: [] })
    expect(JSON.stringify(await db.habits.toArray())).toBe(before)
  })
  it('an import that joins habits reports the widened dates of the kept habit', async () => {
    await db.habits.put(habit('h-pc', 'Walk', 1, 5, 15))
    const out = await importFile(fileOf({ habits: [habit('h-ph', 'walk', 4, 10, 25)] }))
    expect(out.joined).toBe(1)
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: D(5), end_date: D(25) }])
  })
})
