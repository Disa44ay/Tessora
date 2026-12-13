import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addEntry, deleteEntry } from '../../src/controllers/money.js'
import { loadCharts, loadDay, loadHabitDashboard, loadMoneyDashboard } from '../../src/controllers/dashboard.js'
import { addHabit, deleteHabit, setTick } from '../../src/controllers/habits.js'
import { localDate } from '../../src/lib/date.js'
import { setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

const TODAY = '2026-12-04' // a Friday; its calendar week is Mon 2026-11-30 to Sun 2026-12-06
const none = { end_date: '2027-12-31' }

// A habit saved before 2026-12-13 may have no dates. Saving now refuses that (user, 2026-12-13), so the old row is written straight to the table.
async function legacyHabit(name) {
  const now = new Date().toISOString()
  const row = { id: `legacy-${name}`, name, start_date: null, end_date: null, created_at: now, updated_at: now, deleted_at: null }
  await db.habits.add(row)
  return row
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setMeta('currency', 'BDT')
})

// ROADMAP Task 8 tests: percentages ignore out-of-range and future days; totals match a hand count; two currencies stay separate.
describe('loadHabitDashboard', () => {
  it('is empty with no habits', async () => {
    const out = await loadHabitDashboard(TODAY)
    expect(out).toMatchObject({ habits: [], overall: { countable: 0, ticked: 0, percent: null }, dailyAverage: null, weeks: [], months: [], years: [] })
  })

  it('matches a hand count: overall, per habit, daily average and the three period lists', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-01', ...none })).habit
    const b = (await addHabit({ name: 'Read', start_date: '2026-12-03', ...none })).habit
    await setTick(a.id, '2026-12-01', true, TODAY)
    await setTick(a.id, '2026-12-02', true, TODAY)
    await setTick(b.id, '2026-12-03', true, TODAY)
    // Gym counts 12-01..12-04 = 4 days, 2 ticked. Read counts 12-03..12-04 = 2 days, 1 ticked. Overall 3 of 6.
    const out = await loadHabitDashboard(TODAY)
    expect(out.habits).toEqual([
      { id: a.id, name: 'Gym', countable: 4, ticked: 2, percent: 50 },
      { id: b.id, name: 'Read', countable: 2, ticked: 1, percent: 50 },
    ])
    expect(out.overall).toEqual({ countable: 6, ticked: 3, percent: 50 })
    // Per day: 12-01 100, 12-02 100, 12-03 1 of 2 = 50, 12-04 0 of 2 = 0 -> 62.5
    expect(out.dailyAverage).toBe(62.5)
    expect(out.weeks).toEqual([{ key: '2026-11-30', start: '2026-11-30', end: '2026-12-06', countable: 6, ticked: 3, percent: 50 }])
    expect(out.months).toEqual([{ key: '2026-12', start: '2026-12-01', end: '2026-12-31', countable: 6, ticked: 3, percent: 50 }])
    expect(out.years).toEqual([{ key: '2026', start: '2026-01-01', end: '2026-12-31', countable: 6, ticked: 3, percent: 50 }])
  })

  it('lists every week and month back to the first counted day, newest first, with null for a period with no data', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-11-20', end_date: '2026-11-25' })).habit
    await setTick(a.id, '2026-11-20', true, TODAY)
    const out = await loadHabitDashboard(TODAY)
    expect(out.weeks.map((w) => [w.key, w.percent])).toEqual([
      ['2026-11-30', null], // the habit ended on 11-25
      ['2026-11-23', 0], // 11-23, 11-24, 11-25 counted, none ticked
      ['2026-11-16', (1 / 3) * 100], // 11-20..11-22: Fri, Sat, Sun = 3 days, 1 ticked
    ])
    expect(out.months.map((m) => m.key)).toEqual(['2026-12', '2026-11'])
  })

  it('ignores a tick on a future day and a tick outside the dates', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-02', ...none })).habit
    await db.habit_logs.bulkAdd([
      { id: 'f', habit_id: a.id, date: '2026-12-08', done: true, created_at: '2026-12-04T01:00:00.000Z', updated_at: '2026-12-04T01:00:00.000Z', deleted_at: null },
      { id: 'o', habit_id: a.id, date: '2026-12-01', done: true, created_at: '2026-12-04T02:00:00.000Z', updated_at: '2026-12-04T02:00:00.000Z', deleted_at: null },
    ])
    expect((await loadHabitDashboard(TODAY)).overall).toEqual({ countable: 3, ticked: 0, percent: 0 })
  })

  it('leaves out a deleted habit', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-01', ...none })).habit
    await setTick(a.id, '2026-12-01', true, TODAY)
    await deleteHabit(a.id)
    expect((await loadHabitDashboard(TODAY)).habits).toEqual([])
  })

  it('counts a habit with no start date from the earlier of its creation day and first tick', async () => {
    const today = localDate(new Date())
    const a = await legacyHabit('Gym')
    await setTick(a.id, today, true, today)
    const out = await loadHabitDashboard(today)
    expect(out.habits[0]).toMatchObject({ countable: 1, ticked: 1, percent: 100 })
  })
})

describe('loadMoneyDashboard', () => {
  const add = (kind, amount, day, category = 'food') => addEntry({ kind, amount, day, category })

  it('matches a hand count for a month: totals, days, weeks and categories', async () => {
    await add('expense', '100', '2026-12-01')
    await add('expense', '50.50', '2026-12-08', 'rent')
    await add('income', '300', '2026-12-08', 'salary')
    await add('expense', '999', '2026-11-30') // another month
    const out = await loadMoneyDashboard(2026, 12)
    expect(out.totals).toEqual([{ currency: 'BDT', income: 30000, expense: 15050 }])
    expect(out.daily.map((d) => d.day)).toEqual(['2026-12-08', '2026-12-01'])
    expect(out.weekly.map((w) => w.start)).toEqual(['2026-12-28', '2026-12-21', '2026-12-14', '2026-12-07', '2026-12-01'])
    expect(out.weekly[3].totals).toEqual([{ currency: 'BDT', income: 30000, expense: 5050 }])
    expect(out.categories).toEqual([
      { currency: 'BDT', category: 'food', expense: 10000 },
      { currency: 'BDT', category: 'rent', expense: 5050 },
    ])
  })

  it('keeps two currencies apart', async () => {
    await add('expense', '10', '2026-12-01')
    await setMeta('currency', 'USD')
    await add('expense', '5', '2026-12-02')
    const out = await loadMoneyDashboard(2026, 12)
    expect(out.totals).toEqual([
      { currency: 'BDT', income: 0, expense: 1000 },
      { currency: 'USD', income: 0, expense: 500 },
    ])
    expect(out.categories.map((c) => c.currency)).toEqual(['BDT', 'USD'])
  })

  it('is empty for a month with no entries', async () => {
    expect(await loadMoneyDashboard(2026, 12)).toMatchObject({ totals: [], daily: [], categories: [] })
  })
})

describe('loadDay', () => {
  it('returns the day entries newest first, and nothing for a quiet day', async () => {
    await addEntry({ kind: 'expense', amount: '10', day: '2026-12-05' })
    await addEntry({ kind: 'income', amount: '20', day: '2026-12-05', category: 'salary' })
    await addEntry({ kind: 'expense', amount: '30', day: '2026-12-06' })
    expect((await loadDay('2026-12-05')).map((e) => e.amount_minor).sort()).toEqual([1000, 2000])
    expect(await loadDay('2026-12-04')).toEqual([])
  })
})

// Charts (user, 2026-12-13): the controller reads the stored rows and hands them to the pure chart data.
describe('loadCharts', () => {
  it('is empty for the yearly view when nothing is saved', async () => {
    expect(await loadCharts('yearly', 2026, 12, TODAY)).toMatchObject({ buckets: [], habits: [], money: [], pies: [] })
  })

  it('builds the daily view from real habits, ticks and money rows', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-01', ...none })).habit
    await setTick(a.id, '2026-12-01', true, TODAY)
    await addEntry({ kind: 'expense', amount: '100', day: '2026-12-02' })
    await addEntry({ kind: 'income', amount: '300', day: '2026-12-02', category: 'salary' })
    const out = await loadCharts('daily', 2026, 12, TODAY)
    expect(out.buckets).toHaveLength(31)
    expect(out.habits.slice(0, 5).map((d) => d.percent)).toEqual([100, 0, 0, 0, null])
    expect(out.money).toEqual([{ currency: 'BDT', bars: expect.any(Array) }])
    expect(out.money[0].bars[1]).toMatchObject({ income: 30000, expense: 10000 })
    expect(out.pies).toEqual([{ currency: 'BDT', slices: [{ category: 'others', expense: 10000 }] }])
  })

  it('leaves a deleted habit and a deleted entry out', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-01', ...none })).habit
    await setTick(a.id, '2026-12-01', true, TODAY)
    await deleteHabit(a.id)
    const e = await addEntry({ kind: 'expense', amount: '5', day: '2026-12-02' })
    await deleteEntry(e.entry.id)
    const out = await loadCharts('daily', 2026, 12, TODAY)
    expect(out.habits.every((d) => d.percent === null)).toBe(true)
    expect(out.money).toEqual([])
  })

  it('counts a habit with no start date from the earlier of its creation day and first tick, and keeps the newest of two rows for one day (D39)', async () => {
    const today = localDate(new Date())
    const a = await legacyHabit('Gym')
    await setTick(a.id, today, true, today)
    const row = await db.habit_logs.where('habit_id').equals(a.id).first()
    await db.habit_logs.add({ ...row, id: 'older', done: false, updated_at: '2000-01-01T00:00:00.000Z', created_at: '2000-01-01T00:00:00.000Z' })
    const [y, m] = today.split('-').map(Number)
    const out = await loadCharts('daily', y, m, today)
    expect(out.habits.find((d) => d.key === today)).toMatchObject({ countable: 1, ticked: 1, percent: 100 })
  })

  it('shows the years from the first saved entry to this year in the yearly view', async () => {
    await addEntry({ kind: 'expense', amount: '10', day: '2024-03-01' })
    const out = await loadCharts('yearly', 2026, 12, TODAY)
    expect(out.buckets.map((x) => x.label)).toEqual(['2024', '2025', '2026'])
  })
})
