import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addEntry, deleteEntry } from '../../src/controllers/money.js'
import { addNote } from '../../src/controllers/notes.js'
import { addTask, deleteTask, setDone } from '../../src/controllers/tasks.js'
import { loadCharts, loadDay, loadHabitDashboard, loadMoneyDashboard, loadTodaySummary } from '../../src/controllers/dashboard.js'
import { addHabit, deleteHabit, setTick } from '../../src/controllers/habits.js'
import { localDate } from '../../src/lib/date.js'
import { setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

const TODAY = '2026-12-04' // a Friday; its calendar week is Mon 2026-11-30 to Sun 2026-12-06
const none = { end_date: '2027-12-31' }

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
    const a = (await addHabit({ name: 'Gym', start_date: '2026-11-20' })).habit
    await setTick(a.id, '2026-11-20', true, TODAY)
    const out = await loadHabitDashboard(TODAY)
    expect(out.weeks.map((w) => [w.key, w.percent])).toEqual([
      ['2026-11-30', 0], // no end date (user, 2026-12-26): counts to today, none ticked
      ['2026-11-23', 0], // all seven days counted, none ticked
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

  it('keeps the newest of two rows for one habit and day (D39)', async () => {
    const today = localDate(new Date())
    const a = (await addHabit({ name: 'Gym', start_date: '2020-01-01', end_date: '2030-12-31' })).habit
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

// User, 2026-12-26 (design reference): four summary cards on Today. Habits shows ticked of active today and a 7-day strip,
// Money shows this month's income and expense per currency (no net balance, D60), To-dos the pending count, Notes the count.
describe('loadTodaySummary', () => {
  const NOW = new Date(2026, 11, 4, 10, 0)
  it('is all zero with nothing saved, and the strip has the last 7 days ending today', async () => {
    const out = await loadTodaySummary(NOW)
    expect(out).toEqual({
      habits: { ticked: 0, total: 0, rows: [], names: [], week: ['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'].map((day) => ({ day, ticked: false })) },
      money: [],
      hasMoney: false,
      focus: [],
      todos: 0,
      notes: 0,
    })
  })
  it('counts habits that started by today, the ones ticked today, and marks the strip days that have a tick', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-01' })).habit
    await addHabit({ name: 'Read', start_date: '2026-12-01' })
    await addHabit({ name: 'Later', start_date: '2026-12-20' }) // not started yet: not counted
    await setTick(a.id, '2026-12-02', true, TODAY)
    await setTick(a.id, '2026-12-04', true, TODAY)
    const out = (await loadTodaySummary(NOW)).habits
    expect([out.ticked, out.total]).toEqual([1, 2])
    expect(out.week.filter((d) => d.ticked).map((d) => d.day)).toEqual(['2026-12-02', '2026-12-04'])
  })
  // User, 2026-12-27 (D80): the Money Snapshot card shows the button only while there is no live money entry at all, in any month.
  it('hasMoney is false with no entries and with only deleted ones, and true for an entry in another month while the month totals stay empty', async () => {
    expect((await loadTodaySummary(NOW)).hasMoney).toBe(false)
    const gone = (await addEntry({ kind: 'expense', amount: '5', day: '2026-12-02' })).entry
    await deleteEntry(gone.id)
    expect((await loadTodaySummary(NOW)).hasMoney).toBe(false)
    await addEntry({ kind: 'income', amount: '9', day: '2026-11-15' })
    const out = await loadTodaySummary(NOW)
    expect(out.hasMoney).toBe(true)
    expect(out.money).toEqual([])
  })
  // User, 2026-12-27 (D79, mockup 02): the Daily Habits card has one row per started habit, with the last 7 days ending today.
  it('gives one row per started habit with 7 days, and marks only the days inside the habit dates as counted', async () => {
    const a = (await addHabit({ name: 'Gym', start_date: '2026-12-04' })).habit // starts today
    const b = (await addHabit({ name: 'Read', start_date: '2026-11-20' })).habit // started before the week
    await setTick(a.id, '2026-12-04', true, TODAY)
    await setTick(b.id, '2026-12-02', true, TODAY)
    const { rows } = (await loadTodaySummary(NOW)).habits
    expect(rows.map((r) => r.name)).toEqual(['Gym', 'Read'])
    const gym = rows[0]
    expect(gym.days).toHaveLength(7)
    expect(gym.days.map((d) => d.day)).toEqual(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04'])
    expect(gym.days.filter((d) => d.counted).map((d) => d.day)).toEqual(['2026-12-04'])
    expect(gym.days.filter((d) => d.ticked).map((d) => d.day)).toEqual(['2026-12-04'])
    const read = rows[1]
    expect(read.days.every((d) => d.counted)).toBe(true)
    expect(read.days.filter((d) => d.ticked).map((d) => d.day)).toEqual(['2026-12-02'])
  })
  it('leaves a habit that has not started and a deleted habit out of the rows, and lists live names for the starter chips', async () => {
    await addHabit({ name: 'Later', start_date: '2026-12-20' })
    const gone = (await addHabit({ name: 'Gone', start_date: '2026-12-01' })).habit
    await addHabit({ name: 'Gym', start_date: '2026-12-01' })
    await deleteHabit(gone.id)
    const { rows, names } = (await loadTodaySummary(NOW)).habits
    expect(rows.map((r) => r.name)).toEqual(['Gym'])
    expect(names.sort()).toEqual(['Gym', 'Later']) // a habit not started yet still hides its chip (D78); a deleted one does not
  })
  it('totals this month income and expense per currency and ignores other months', async () => {
    await addEntry({ kind: 'income', amount: '300', currency: 'BDT', category: 'salary', description: '', day: '2026-12-02' })
    await addEntry({ kind: 'expense', amount: '100.50', currency: 'BDT', category: 'food', description: '', day: '2026-12-03' })
    await addEntry({ kind: 'expense', amount: '999', currency: 'BDT', category: 'food', description: '', day: '2026-11-30' })
    const { money } = await loadTodaySummary(NOW)
    expect(money).toEqual([{ currency: 'BDT', income: 30000, expense: 10050 }])
  })
  // User, 2026-12-28 (D79): Today's Focus is the first three of today's pending to-dos, earliest due first; ticked, deleted, other-day and not-done ones stay out.
  it('focus lists at most three of today\'s pending to-dos, earliest first, without ticked, deleted or other-day ones', async () => {
    const at = async (title, day, time) => (await addTask({ title, day, time })).task
    await at('Fourth', '2026-12-04', '20:00')
    await at('First', '2026-12-04', '09:00')
    await at('Tomorrow', '2026-12-05', '09:00')
    const done = await at('Done', '2026-12-04', '08:00')
    const gone = await at('Gone', '2026-12-04', '08:30')
    await at('Third', '2026-12-04', '15:00')
    await at('Second', '2026-12-04', '12:00')
    await setDone(done.id, true)
    await deleteTask(gone.id)
    const out = await loadTodaySummary(NOW)
    expect(out.focus.map((t) => t.title)).toEqual(['First', 'Second', 'Third'])
    expect(out.focus[0]).toEqual({ id: expect.any(String), title: 'First' })
    expect(out.todos).toBe(5) // the stat card still counts every pending to-do
  })
  it('focus moves the next pending to-do up once one is ticked', async () => {
    const first = (await addTask({ title: 'A', day: '2026-12-04', time: '09:00' })).task
    for (const [t, h] of [['B', '10:00'], ['C', '11:00'], ['D', '12:00']]) await addTask({ title: t, day: '2026-12-04', time: h })
    expect((await loadTodaySummary(NOW)).focus.map((t) => t.title)).toEqual(['A', 'B', 'C'])
    await setDone(first.id, true)
    expect((await loadTodaySummary(NOW)).focus.map((t) => t.title)).toEqual(['B', 'C', 'D'])
  })
  it('counts pending to-dos only, and live notes', async () => {
    await addTask({ title: 'Pay rent', day: '2026-12-10', time: '09:00' })
    await addTask({ title: 'Old', day: '2026-12-01', time: '09:00' }) // more than 24 hours late: not done, not pending
    await addNote({ title: '', body: 'one' })
    await addNote({ title: 'T', body: 'two' })
    const out = await loadTodaySummary(NOW)
    expect([out.todos, out.notes]).toEqual([1, 2])
  })
})
