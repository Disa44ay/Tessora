import { describe, expect, it } from 'vitest'
import { buildCharts } from '../../src/lib/chart-data.js'

// ROADMAP Task 8 (charts, user 2026-12-13): daily = days of a month, weekly = Monday-Sunday weeks of a month,
// monthly = months of a year, yearly = every year with data. Currencies are never summed (D38).
const TODAY = '2026-12-04' // a Friday
const habit = (id, start, end = '2027-12-31') => ({ id, name: id, start_date: start, end_date: end })
const ticks = (obj) => new Map(Object.entries(obj).map(([id, days]) => [id, new Set(days)]))
const entry = (kind, minor, day, currency = 'BDT', category = 'food') => ({
  kind,
  amount_minor: minor,
  currency,
  category,
  occurred_at: new Date(`${day}T12:00:00`).toISOString(),
})
const base = { today: TODAY, habits: [], ticks: new Map(), entries: [] }

describe('daily view', () => {
  const out = buildCharts({ ...base, view: 'daily', year: 2026, month: 12, habits: [habit('a', '2026-12-01')], ticks: ticks({ a: ['2026-12-01', '2026-12-03'] }) })
  it('has one bar per day of the month, labelled by day number', () => {
    expect(out.buckets).toHaveLength(31)
    expect(out.buckets[0]).toMatchObject({ key: '2026-12-01', label: '01', start: '2026-12-01', end: '2026-12-01' })
    expect(out.buckets[30].label).toBe('31')
  })
  it('gives a ticked day 100, an unticked counted day 0, and a future day no data', () => {
    const p = out.habits.map((b) => b.percent)
    expect(p.slice(0, 4)).toEqual([100, 0, 100, 0])
    expect(p[4]).toBeNull()
  })
  it('leaves a leap-year February at 29 days', () => {
    expect(buildCharts({ ...base, view: 'daily', year: 2028, month: 2 }).buckets).toHaveLength(29)
  })
})

describe('weekly view', () => {
  const entries = [entry('expense', 1000, '2026-12-01'), entry('income', 5000, '2026-12-08'), entry('expense', 700, '2026-12-08')]
  const out = buildCharts({ ...base, view: 'weekly', year: 2026, month: 12, entries })
  it('lists the Monday-Sunday weeks of the month oldest first, cut at the month ends', () => {
    expect(out.buckets.map((b) => [b.start, b.end])).toEqual([
      ['2026-12-01', '2026-12-06'],
      ['2026-12-07', '2026-12-13'],
      ['2026-12-14', '2026-12-20'],
      ['2026-12-21', '2026-12-27'],
      ['2026-12-28', '2026-12-31'],
    ])
    expect(out.buckets[0].label).toBe('01-06')
  })
  it('totals income and expense per week, with zero for a quiet week', () => {
    expect(out.money).toEqual([
      {
        currency: 'BDT',
        bars: [
          { key: '2026-12-01', label: '01-06', income: 0, expense: 1000 },
          { key: '2026-12-07', label: '07-13', income: 5000, expense: 700 },
          { key: '2026-12-14', label: '14-20', income: 0, expense: 0 },
          { key: '2026-12-21', label: '21-27', income: 0, expense: 0 },
          { key: '2026-12-28', label: '28-31', income: 0, expense: 0 },
        ],
      },
    ])
  })
})

describe('monthly view', () => {
  const entries = [entry('expense', 100, '2026-11-30'), entry('expense', 200, '2026-12-01'), entry('income', 900, '2026-12-31'), entry('expense', 400, '2025-12-31')]
  const out = buildCharts({ ...base, view: 'monthly', year: 2026, month: 1, entries })
  it('has 12 bars for the year labelled 01 to 12', () => {
    expect(out.buckets.map((b) => b.label)).toEqual(['01', '02', '03', '04', '05', '06', '07', '08', '09', '10', '11', '12'])
  })
  it('keeps each entry in its own month and leaves other years out', () => {
    const bars = out.money[0].bars
    expect(bars[10]).toMatchObject({ income: 0, expense: 100 })
    expect(bars[11]).toMatchObject({ income: 900, expense: 200 })
    expect(bars.reduce((s, b) => s + b.expense, 0)).toBe(300)
  })
  it('works out a month percentage from all its counted days', () => {
    const a = buildCharts({ ...base, view: 'monthly', year: 2026, month: 1, habits: [habit('a', '2026-11-01')], ticks: ticks({ a: ['2026-11-01', '2026-11-02', '2026-11-03'] }) })
    expect(a.habits[10]).toMatchObject({ countable: 30, ticked: 3, percent: 10 }) // November has 30 days, all in the past
    expect(a.habits[11]).toMatchObject({ countable: 4, ticked: 0, percent: 0 }) // 12-01..12-04
    expect(a.habits[0].percent).toBeNull() // before the habit started
  })
})

describe('yearly view', () => {
  it('has no bars and no data when nothing is saved', () => {
    expect(buildCharts({ ...base, view: 'yearly', year: 2026, month: 12 })).toMatchObject({ buckets: [], habits: [], money: [], pies: [] })
  })
  it('runs from the first year with data to the later of this year and the last year with data', () => {
    const out = buildCharts({ ...base, view: 'yearly', year: 2026, month: 12, habits: [habit('a', '2025-06-01')], entries: [entry('expense', 100, '2024-03-01'), entry('expense', 50, '2027-01-02')] })
    expect(out.buckets.map((b) => b.label)).toEqual(['2024', '2025', '2026', '2027'])
    expect(out.money[0].bars.map((b) => b.expense)).toEqual([100, 0, 0, 50])
  })
})

describe('two currencies', () => {
  const entries = [entry('expense', 1000, '2026-12-01', 'USD'), entry('expense', 500, '2026-12-01', 'BDT'), entry('income', 300, '2026-12-02', 'USD', 'salary')]
  const out = buildCharts({ ...base, view: 'daily', year: 2026, month: 12, entries })
  it('gives each currency its own bars and never adds them together', () => {
    expect(out.money.map((m) => m.currency)).toEqual(['BDT', 'USD'])
    expect(out.money[0].bars[0]).toMatchObject({ income: 0, expense: 500 })
    expect(out.money[1].bars[0]).toMatchObject({ income: 0, expense: 1000 })
    expect(out.money[1].bars[1]).toMatchObject({ income: 300, expense: 0 })
  })
  it('gives each currency its own pie of expenses only, largest first', () => {
    expect(out.pies).toEqual([
      { currency: 'BDT', slices: [{ category: 'food', expense: 500 }] },
      { currency: 'USD', slices: [{ category: 'food', expense: 1000 }] },
    ])
  })
})

describe('pie range', () => {
  it('covers the whole shown range: the month in daily and weekly views, the year in the monthly view', () => {
    const entries = [entry('expense', 100, '2026-12-05', 'BDT', 'food'), entry('expense', 200, '2026-11-05', 'BDT', 'rent')]
    expect(buildCharts({ ...base, view: 'daily', year: 2026, month: 12, entries }).pies[0].slices).toEqual([{ category: 'food', expense: 100 }])
    expect(buildCharts({ ...base, view: 'weekly', year: 2026, month: 11, entries }).pies[0].slices).toEqual([{ category: 'rent', expense: 200 }])
    expect(buildCharts({ ...base, view: 'monthly', year: 2026, month: 1, entries }).pies[0].slices).toEqual([
      { category: 'rent', expense: 200 },
      { category: 'food', expense: 100 },
    ])
  })
  it('has no pie when there is no spending in range, even with income', () => {
    expect(buildCharts({ ...base, view: 'daily', year: 2026, month: 12, entries: [entry('income', 100, '2026-12-05', 'BDT', 'salary')] }).pies).toEqual([])
  })
})

it('rejects an unknown view', () => {
  expect(() => buildCharts({ ...base, view: 'hourly', year: 2026, month: 12 })).toThrow('Unknown view')
})
