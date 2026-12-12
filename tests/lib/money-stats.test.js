import { describe, expect, it } from 'vitest'
import { categoryTotals, dailyTotals, entriesOn, periodTotals, weeklyTotals } from '../../src/lib/money-stats.js'

let n = 0
// An entry at local time on a day, like the Money screen saves it (12:00) unless a time is given.
const e = (day, kind, minor, currency = 'BDT', category = 'food', hour = 12, minute = 0) => {
  const [y, m, d] = day.split('-').map(Number)
  const at = new Date(y, m - 1, d, hour, minute).toISOString()
  return { id: `e${++n}`, kind, amount_minor: minor, currency, category, occurred_at: at, created_at: at, updated_at: at, deleted_at: null }
}

// ROADMAP Task 8: totals match a hand count; two currencies stay separate (D38, F21).
describe('periodTotals', () => {
  const list = [
    e('2026-12-01', 'expense', 10000),
    e('2026-12-01', 'income', 50000),
    e('2026-12-15', 'expense', 2550),
    e('2026-11-30', 'expense', 999), // outside
    e('2027-01-01', 'income', 999), // outside
  ]
  it('sums income and expense per currency for the days given, both ends included', () => {
    expect(periodTotals(list, '2026-12-01', '2026-12-31')).toEqual([{ currency: 'BDT', income: 50000, expense: 12550 }])
    expect(periodTotals(list, '2026-12-15', '2026-12-15')).toEqual([{ currency: 'BDT', income: 0, expense: 2550 }])
  })
  it('never adds two currencies together, and lists them in code order', () => {
    const mixed = [e('2026-12-01', 'expense', 1000, 'USD'), e('2026-12-02', 'expense', 500, 'BDT'), e('2026-12-03', 'income', 200, 'USD')]
    expect(periodTotals(mixed, '2026-12-01', '2026-12-31')).toEqual([
      { currency: 'BDT', income: 0, expense: 500 },
      { currency: 'USD', income: 200, expense: 1000 },
    ])
  })
  it('is empty when nothing falls in the days', () => {
    expect(periodTotals(list, '2026-10-01', '2026-10-31')).toEqual([])
    expect(periodTotals([], '2026-12-01', '2026-12-31')).toEqual([])
  })
  it('puts an entry on its local day, also just before midnight and just after', () => {
    const late = [e('2026-12-05', 'expense', 100, 'BDT', 'food', 23, 59), e('2026-12-06', 'expense', 200, 'BDT', 'food', 0, 1)]
    expect(periodTotals(late, '2026-12-05', '2026-12-05')).toEqual([{ currency: 'BDT', income: 0, expense: 100 }])
    expect(periodTotals(late, '2026-12-06', '2026-12-06')).toEqual([{ currency: 'BDT', income: 0, expense: 200 }])
  })
})

describe('dailyTotals', () => {
  it('lists only days that have entries, newest first, with totals per currency', () => {
    const list = [
      e('2026-12-01', 'expense', 100),
      e('2026-12-01', 'expense', 50),
      e('2026-12-03', 'income', 900),
      e('2026-12-03', 'expense', 10, 'USD'),
    ]
    expect(dailyTotals(list, '2026-12-01', '2026-12-31')).toEqual([
      {
        day: '2026-12-03',
        totals: [
          { currency: 'BDT', income: 900, expense: 0 },
          { currency: 'USD', income: 0, expense: 10 },
        ],
      },
      { day: '2026-12-01', totals: [{ currency: 'BDT', income: 0, expense: 150 }] },
    ])
  })
  it('is empty with no entries in the days', () => {
    expect(dailyTotals([e('2026-11-01', 'expense', 1)], '2026-12-01', '2026-12-31')).toEqual([])
  })
})

// A week is a calendar week, Monday to Sunday (user, 2026-12-12). Weeks are cut at the ends of the range so they add up to its total.
describe('weeklyTotals', () => {
  it('splits a month into Monday to Sunday weeks cut at the month ends, newest first', () => {
    // December 2026 starts on a Tuesday: first week is Tue 1 to Sun 6.
    const list = [e('2026-12-01', 'expense', 100), e('2026-12-06', 'expense', 10), e('2026-12-07', 'income', 500), e('2026-12-31', 'expense', 7)]
    const out = weeklyTotals(list, '2026-12-01', '2026-12-31')
    expect(out.map((w) => [w.start, w.end])).toEqual([
      ['2026-12-28', '2026-12-31'],
      ['2026-12-21', '2026-12-27'],
      ['2026-12-14', '2026-12-20'],
      ['2026-12-07', '2026-12-13'],
      ['2026-12-01', '2026-12-06'],
    ])
    expect(out[0].totals).toEqual([{ currency: 'BDT', income: 0, expense: 7 }])
    expect(out[3].totals).toEqual([{ currency: 'BDT', income: 500, expense: 0 }])
    expect(out[4].totals).toEqual([{ currency: 'BDT', income: 0, expense: 110 }])
    expect(out[1].totals).toEqual([]) // a week with no entries is listed with empty totals
  })
  it('adds up to the period total', () => {
    const list = [e('2026-12-01', 'expense', 100), e('2026-12-09', 'expense', 40), e('2026-12-30', 'expense', 3)]
    const weeks = weeklyTotals(list, '2026-12-01', '2026-12-31')
    const sum = weeks.flatMap((w) => w.totals).reduce((s, t) => s + t.expense, 0)
    expect(sum).toBe(periodTotals(list, '2026-12-01', '2026-12-31')[0].expense)
  })
})

describe('categoryTotals', () => {
  it('sums expenses only, per currency and category, largest first, then by name', () => {
    const list = [
      e('2026-12-01', 'expense', 100, 'BDT', 'food'),
      e('2026-12-02', 'expense', 300, 'BDT', 'rent'),
      e('2026-12-03', 'expense', 50, 'BDT', 'food'),
      e('2026-12-03', 'expense', 150, 'BDT', 'bill'),
      e('2026-12-04', 'income', 9999, 'BDT', 'salary'), // income is not spending
      e('2026-12-05', 'expense', 20, 'USD', 'food'),
      e('2026-11-30', 'expense', 777, 'BDT', 'food'), // outside
    ]
    expect(categoryTotals(list, '2026-12-01', '2026-12-31')).toEqual([
      { currency: 'BDT', category: 'rent', expense: 300 },
      { currency: 'BDT', category: 'bill', expense: 150 },
      { currency: 'BDT', category: 'food', expense: 150 },
      { currency: 'USD', category: 'food', expense: 20 },
    ])
  })
  it('is empty when there is no spending', () => {
    expect(categoryTotals([e('2026-12-01', 'income', 5)], '2026-12-01', '2026-12-31')).toEqual([])
  })
})

describe('entriesOn', () => {
  it('returns the entries of one local day, newest first', () => {
    const a = e('2026-12-05', 'expense', 1, 'BDT', 'food', 9, 0)
    const b = e('2026-12-05', 'income', 2, 'BDT', 'salary', 18, 30)
    const other = e('2026-12-06', 'expense', 3)
    expect(entriesOn([a, other, b], '2026-12-05').map((x) => x.id)).toEqual([b.id, a.id])
  })
  it('is empty for a day with no entries', () => {
    expect(entriesOn([e('2026-12-05', 'expense', 1)], '2026-12-04')).toEqual([])
  })
})
