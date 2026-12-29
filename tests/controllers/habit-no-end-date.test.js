import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportAll } from '../../src/controllers/export.js'
import { addHabit, editHabit, loadMonth } from '../../src/controllers/habits.js'
import { importFile, joinExisting } from '../../src/controllers/import.js'
import { db } from '../../src/models/schema.js'

// User, 2026-12-26 (reverses D71): a habit has a start date and no end date. An end date already stored is kept, not shown, not counted.
// The fixture is a version 1 file with habits that have an end after the start, an end before the start, and no end.
const FIXTURE = readFileSync(new URL('../fixtures/export-v1-habit-dates.json', import.meta.url), 'utf8')
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const byName = async (name) => (await db.habits.toArray()).find((h) => h.name === name)
beforeEach(wipe)

describe('older data with end dates (version 1 fixture)', () => {
  it('imports every habit and tick with no record lost, end dates untouched', async () => {
    const out = await importFile(FIXTURE)
    expect(out.added).toBeGreaterThan(0)
    const file = JSON.parse(FIXTURE).data
    for (const table of Object.keys(file)) expect(await db[table].count()).toBe(file[table].length)
    expect(await db.habits.count()).toBe(4)
    expect(await db.habit_logs.count()).toBe(4)
    expect((await byName('reading')).end_date).toBe('2026-12-15')
    expect((await byName('swim')).end_date).toBe('2026-12-05')
    expect((await byName('water')).end_date).toBeUndefined()
  })

  it('exports them again with the same end dates, and the habit with none still has none', async () => {
    await importFile(FIXTURE)
    const habits = (await exportAll()).data.habits
    const get = (name) => habits.find((h) => h.name === name)
    expect(get('reading').end_date).toBe('2026-12-15')
    expect(get('swim').end_date).toBe('2026-12-05')
    expect('end_date' in get('water')).toBe(false)
  })

  it('a tick after an old end date still counts and shows in the month', async () => {
    await importFile(FIXTURE)
    const month = await loadMonth(2026, 12)
    const reading = month.habits.find((h) => h.name === 'reading')
    expect(reading).toBeTruthy()
    expect(month.ticks.get(reading.id)?.has('2026-12-20')).toBe(true) // the tick of 20 December, after the end date of 15 December
  })
})

describe('adding and editing a habit', () => {
  it('adds a habit with a start date only, and stores no end date', async () => {
    const out = await addHabit({ name: 'Water', start_date: '2026-12-10' })
    expect(out.status).toBe('saved')
    expect('end_date' in (await byName('Water'))).toBe(false)
  })

  it('ignores an end date passed in: it is not stored', async () => {
    await addHabit({ name: 'Water', start_date: '2026-12-10', end_date: '2026-12-31' })
    expect('end_date' in (await byName('Water'))).toBe(false)
  })

  it('refuses a habit with no start date with its own reason', async () => {
    expect(await addHabit({ name: 'Water', start_date: '' })).toEqual({ status: 'rejected', reason: 'no_start_date' })
    expect(await db.habits.count()).toBe(0)
  })

  it('editing keeps an end date that is already stored', async () => {
    await importFile(FIXTURE)
    const reading = await byName('reading')
    expect((await editHabit(reading.id, { name: 'reading more' })).status).toBe('saved')
    expect((await byName('reading more')).end_date).toBe('2026-12-15')
  })

  it('editing still refuses clearing the start date', async () => {
    await importFile(FIXTURE)
    const water = await byName('water')
    expect(await editHabit(water.id, { start_date: '' })).toEqual({ status: 'rejected', reason: 'no_start_date' })
    expect((await byName('water')).start_date).toBe('2026-12-01')
  })
})

describe('merging copies of a habit (D70 changed): the earliest start wins, the end date is not combined', () => {
  const T = (d) => `2026-11-${String(d).padStart(2, '0')}T08:00:00.000Z`
  const habit = (id, start, updated, extra = {}) => ({ id, name: 'Walk', start_date: start, created_at: T(1), updated_at: T(updated), deleted_at: null, ...extra })
  const fileOf = (habits) => JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(28), settings: { country: 'Bangladesh', currency: 'BDT' }, data: { tasks: [], notes: [], money: [], categories: [], habits, habit_logs: [] } })

  it('the incoming copy wins with a later start: the row keeps the earlier start the device already had, and says nothing', async () => {
    await db.habits.put(habit('h1', '2026-12-05', 2))
    const out = await importFile(fileOf([habit('h1', '2026-12-10', 3)]))
    expect((await byName('Walk')).start_date).toBe('2026-12-05')
    expect(out.datesChanged).toEqual([])
  })

  it('the incoming copy starts earlier than the device: the row takes the earlier start and reports it', async () => {
    await db.habits.put(habit('h1', '2026-12-10', 5))
    const out = await importFile(fileOf([habit('h1', '2026-12-05', 2)]))
    expect((await byName('Walk')).start_date).toBe('2026-12-05')
    expect(out.datesChanged).toEqual([{ name: 'Walk', start_date: '2026-12-05' }])
  })

  it('an end date on the winning row is kept as it is, not combined with the other copy', async () => {
    await db.habits.put(habit('h1', '2026-12-10', 2, { end_date: '2026-12-31' }))
    await importFile(fileOf([habit('h1', '2026-12-05', 3, { end_date: '2026-12-08' })]))
    const row = await byName('Walk')
    expect(row.start_date).toBe('2026-12-05')
    expect(row.end_date).toBe('2026-12-08')
  })

  it('different end dates alone change nothing and say nothing', async () => {
    await db.habits.put(habit('h1', '2026-12-05', 2, { end_date: '2026-12-31' }))
    const out = await importFile(fileOf([habit('h1', '2026-12-05', 3, { end_date: '2026-12-08' })]))
    expect(out.datesChanged).toEqual([])
  })

  it('joining same-name habits on the device keeps the earliest start', async () => {
    await db.habits.put(habit('h1', '2026-12-10', 2))
    await db.habits.put({ ...habit('h2', '2026-12-03', 3), created_at: T(2) })
    const out = await joinExisting()
    expect(out.joined).toBe(1)
    const live = (await db.habits.toArray()).filter((h) => h.deleted_at === null)
    expect(live).toHaveLength(1)
    expect(live[0].start_date).toBe('2026-12-03')
  })
})
