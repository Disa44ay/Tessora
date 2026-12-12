import { describe, expect, it } from 'vitest'
import { dailyAverage, firstCountedDay, periodsOf, statsFor } from '../../src/lib/habit-stats.js'

const habit = (id, start = null, end = null, created = '2026-12-01T10:00:00.000Z') => ({ id, start_date: start, end_date: end, created_at: created })
const ticks = (obj) => new Map(Object.entries(obj).map(([id, days]) => [id, new Set(days)]))
const days = (a, b) => {
  const out = []
  for (let d = new Date(`${a}T12:00:00Z`); d <= new Date(`${b}T12:00:00Z`); d = new Date(d.getTime() + 86400000)) out.push(d.toISOString().slice(0, 10))
  return out
}

// ROADMAP Task 8: ticked days / days in range. Out-of-range and future days are ignored.
describe('statsFor', () => {
  const today = '2026-12-10'
  it('counts ticked days over countable days, per habit and overall', () => {
    const h = [habit('a', '2026-12-01'), habit('b', '2026-12-01')]
    const t = ticks({ a: ['2026-12-01', '2026-12-02'], b: ['2026-12-01'] })
    const out = statsFor(h, t, days('2026-12-01', '2026-12-04'), today)
    expect(out.perHabit.get('a')).toEqual({ countable: 4, ticked: 2, percent: 50 })
    expect(out.perHabit.get('b')).toEqual({ countable: 4, ticked: 1, percent: 25 })
    expect(out.overall).toEqual({ countable: 8, ticked: 3, percent: 37.5 })
  })
  it('ignores future days: they are not counted and a tick on one is not counted', () => {
    const h = [habit('a', '2026-12-01')]
    const out = statsFor(h, ticks({ a: ['2026-12-10', '2026-12-11'] }), days('2026-12-08', '2026-12-12'), today)
    expect(out.perHabit.get('a')).toEqual({ countable: 3, ticked: 1, percent: (1 / 3) * 100 })
  })
  it('ignores days outside the habit dates, and a tick outside them', () => {
    const h = [habit('a', '2026-12-03', '2026-12-05')]
    const out = statsFor(h, ticks({ a: ['2026-12-02', '2026-12-04'] }), days('2026-12-01', '2026-12-08'), today)
    expect(out.perHabit.get('a')).toEqual({ countable: 3, ticked: 1, percent: (1 / 3) * 100 })
  })
  it('gives percent null, not 0, when no day counts (user, 2026-12-12)', () => {
    const h = [habit('a', '2026-12-20')]
    const out = statsFor(h, ticks({}), days('2026-12-01', '2026-12-08'), today)
    expect(out.perHabit.get('a')).toEqual({ countable: 0, ticked: 0, percent: null })
    expect(out.overall.percent).toBeNull()
  })
  it('is 0 when days count and none is ticked, and 100 when all are', () => {
    const h = [habit('a', '2026-12-01')]
    expect(statsFor(h, ticks({}), days('2026-12-01', '2026-12-02'), today).overall.percent).toBe(0)
    expect(statsFor(h, ticks({ a: ['2026-12-01', '2026-12-02'] }), days('2026-12-01', '2026-12-02'), today).overall.percent).toBe(100)
  })
  it('has no rows and null for no habits', () => {
    const out = statsFor([], ticks({}), days('2026-12-01', '2026-12-02'), today)
    expect(out.overall).toEqual({ countable: 0, ticked: 0, percent: null })
    expect(out.perHabit.size).toBe(0)
  })
})

// A habit with no start date counts from its first day: the earlier of the day it was created and its first tick (user to confirm).
describe('firstCountedDay', () => {
  it('is the start date when there is one', () => {
    expect(firstCountedDay(habit('a', '2026-12-05'), ['2026-12-01'])).toBe('2026-12-05')
  })
  it('is the creation day when there is no start date and no earlier tick', () => {
    expect(firstCountedDay(habit('a', null, null, new Date(2026, 11, 3, 9).toISOString()), [])).toBe('2026-12-03')
  })
  it('is the first tick when it is before the creation day', () => {
    expect(firstCountedDay(habit('a', null, null, new Date(2026, 11, 3, 9).toISOString()), ['2026-12-01', '2026-12-02'])).toBe('2026-12-01')
  })
})

describe('dailyAverage', () => {
  const today = '2026-12-10'
  it('averages the per-day percentage over days that have at least one countable habit', () => {
    const h = [habit('a', '2026-12-01'), habit('b', '2026-12-01')]
    // day 1: 2 of 2 = 100, day 2: 1 of 2 = 50, day 3: 0 of 2 = 0 -> average 50
    const t = ticks({ a: ['2026-12-01', '2026-12-02'], b: ['2026-12-01'] })
    expect(dailyAverage(h, t, days('2026-12-01', '2026-12-03'), today)).toBe(50)
  })
  it('skips days with no countable habit, and future days', () => {
    const h = [habit('a', '2026-12-02')]
    const t = ticks({ a: ['2026-12-02'] })
    expect(dailyAverage(h, t, days('2026-12-01', '2026-12-12'), today)).toBe((1 + 0 * 8) / 9 * 100) // days 2..10 count, only day 2 ticked
  })
  it('is null when no day counts', () => {
    expect(dailyAverage([habit('a', '2027-01-01')], ticks({}), days('2026-12-01', '2026-12-05'), today)).toBeNull()
    expect(dailyAverage([], ticks({}), days('2026-12-01', '2026-12-05'), today)).toBeNull()
  })
})

// User, 2026-12-12: a week is a calendar week, Monday to Sunday. Weekly, monthly and yearly are lists of past periods, newest first.
describe('periodsOf', () => {
  it('lists calendar weeks Monday to Sunday, newest first, from the first day to the day given', () => {
    // 2026-12-10 is a Thursday; its week starts Monday 2026-12-07. 2026-11-30 is a Monday.
    const out = periodsOf('week', '2026-11-30', '2026-12-10')
    expect(out.map((p) => [p.start, p.end])).toEqual([
      ['2026-12-07', '2026-12-13'],
      ['2026-11-30', '2026-12-06'],
    ])
    expect(out[1].days).toHaveLength(7)
  })
  it('puts a first day that is mid-week in the week that contains it', () => {
    const out = periodsOf('week', '2026-12-02', '2026-12-10')
    expect(out.map((p) => p.start)).toEqual(['2026-12-07', '2026-11-30'])
  })
  it('lists calendar months with their real length', () => {
    const out = periodsOf('month', '2026-02-15', '2026-04-02')
    expect(out.map((p) => [p.key, p.start, p.end, p.days.length])).toEqual([
      ['2026-04', '2026-04-01', '2026-04-30', 30],
      ['2026-03', '2026-03-01', '2026-03-31', 31],
      ['2026-02', '2026-02-01', '2026-02-28', 28],
    ])
  })
  it('lists calendar years, with a leap year of 366 days', () => {
    const out = periodsOf('year', '2027-06-01', '2028-02-01')
    expect(out.map((p) => [p.key, p.days.length])).toEqual([
      ['2028', 366],
      ['2027', 365],
    ])
  })
  it('gives one period when the first day is in the same period as the last', () => {
    expect(periodsOf('month', '2026-12-03', '2026-12-10')).toHaveLength(1)
  })
  it('keys a week by its Monday, a month by YYYY-MM and a year by YYYY', () => {
    expect(periodsOf('week', '2026-12-10', '2026-12-10')[0].key).toBe('2026-12-07')
    expect(periodsOf('month', '2026-12-10', '2026-12-10')[0].key).toBe('2026-12')
    expect(periodsOf('year', '2026-12-10', '2026-12-10')[0].key).toBe('2026')
  })
  it('is empty when the first day is after the last', () => {
    expect(periodsOf('week', '2026-12-11', '2026-12-10')).toEqual([])
  })
  it('rejects an unknown kind', () => {
    expect(() => periodsOf('decade', '2026-01-01', '2026-12-10')).toThrow()
  })
})
