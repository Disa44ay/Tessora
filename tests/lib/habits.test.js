import { describe, expect, it } from 'vitest'
import { canTick, combineDates, datesProblem, daysOfMonth, hasHabitName, inHabitDates } from '../../src/lib/habits.js'

// ROADMAP Task 4, PRD F9: today and past days can be ticked, future days cannot;
// days outside a habit's dates are greyed and not counted.
describe('daysOfMonth', () => {
  it('lists every day of the month as YYYY-MM-DD', () => {
    const days = daysOfMonth(2026, 12)
    expect(days).toHaveLength(31)
    expect(days[0]).toBe('2026-12-01')
    expect(days[30]).toBe('2026-12-31')
  })
  it.each([
    [2026, 2, 28],
    [2028, 2, 29],
    [2100, 2, 28],
    [2000, 2, 29],
    [2026, 4, 30],
  ])('has the right length for %i-%i', (year, month, length) => {
    expect(daysOfMonth(year, month)).toHaveLength(length)
  })
})

describe('inHabitDates', () => {
  it('includes the start and end days themselves', () => {
    const habit = { start_date: '2026-12-03', end_date: '2026-12-07' }
    expect(inHabitDates(habit, '2026-12-02')).toBe(false)
    expect(inHabitDates(habit, '2026-12-03')).toBe(true)
    expect(inHabitDates(habit, '2026-12-07')).toBe(true)
    expect(inHabitDates(habit, '2026-12-08')).toBe(false)
  })
})

describe('canTick', () => {
  const habit = { start_date: '2026-12-03', end_date: '2026-12-20' }
  it('allows today and past days inside the dates', () => {
    expect(canTick(habit, '2026-12-10', '2026-12-10')).toBe(true)
    expect(canTick(habit, '2026-12-04', '2026-12-10')).toBe(true)
  })
  it('refuses a future day', () => {
    expect(canTick(habit, '2026-12-11', '2026-12-10')).toBe(false)
  })
  it('refuses a day outside the dates', () => {
    expect(canTick(habit, '2026-12-02', '2026-12-10')).toBe(false)
    expect(canTick({ ...habit, end_date: '2026-12-08' }, '2026-12-09', '2026-12-10')).toBe(false)
  })
})

// D70 (user, 2026-12-13): two copies of a habit keep the earliest start date and the latest end date.
describe('combineDates', () => {
  const a = { start_date: '2026-12-05', end_date: '2026-12-15' }
  const b = { start_date: '2026-12-10', end_date: '2026-12-25' }
  it('keeps the earliest start and the latest end', () => {
    expect(combineDates(a, b)).toEqual({ start_date: '2026-12-05', end_date: '2026-12-25' })
  })
  it('gives the same result in either order and when run again', () => {
    expect(combineDates(b, a)).toEqual(combineDates(a, b))
    expect(combineDates(combineDates(a, b), a)).toEqual(combineDates(a, b))
  })
  it('keeps the dates when one range holds the other', () => {
    expect(combineDates(a, { start_date: '2026-12-07', end_date: '2026-12-09' })).toEqual({ start_date: '2026-12-05', end_date: '2026-12-15' })
  })
})

// User, 2026-12-13: a habit needs both a start date and an end date. This replaces the optional dates of F9 and D58.
describe('datesProblem', () => {
  it('accepts equal dates and a normal range', () => {
    expect(datesProblem('2026-12-01', '2026-12-01')).toBeNull()
    expect(datesProblem('2026-12-01', '2026-12-31')).toBeNull()
  })
  it.each([[null], [undefined], ['']])('names a missing start date %j', (start) => {
    expect(datesProblem(start, '2026-12-31')).toBe('no_start_date')
  })
  it.each([[null], [undefined], ['']])('names a missing end date %j', (end) => {
    expect(datesProblem('2026-12-01', end)).toBe('no_end_date')
  })
  it('names the start first when both are missing', () => {
    expect(datesProblem(null, null)).toBe('no_start_date')
  })
  it('names the problem when the end is before the start', () => {
    expect(datesProblem('2026-12-05', '2026-12-04')).toBe('end_before_start')
  })
})

// D67 (user, 2026-12-13, replacing the exact-match part of D58): two live habits cannot share a name, ignoring capitals and
// spaces at the ends, so "Gym", "gym" and "GYM " are the same name while "Gym2" is different.
describe('hasHabitName', () => {
  it('treats ß and ss as one name when saving (D67, user 2026-12-24)', () => {
    expect(hasHabitName([{ id: 'a', name: 'Straße', deleted_at: null }], 'STRASSE')).toBe(true)
  })
  const habits = [
    { id: 'a', name: 'Gym', deleted_at: null },
    { id: 'b', name: 'Read', deleted_at: '2026-12-01T00:00:00.000Z' },
  ]
  it('finds an exact match', () => {
    expect(hasHabitName(habits, 'Gym')).toBe(true)
  })
  it('treats a different case or spaces at the ends as the same name (D67)', () => {
    expect(hasHabitName(habits, 'gym')).toBe(true)
    expect(hasHabitName(habits, 'GYM')).toBe(true)
    expect(hasHabitName(habits, ' Gym ')).toBe(true)
  })
  it('treats a name with an extra character as a different name', () => {
    expect(hasHabitName(habits, 'Gym2')).toBe(false)
    expect(hasHabitName(habits, 'Gy m')).toBe(false)
  })
  it('ignores a deleted habit, so its name can be used again', () => {
    expect(hasHabitName(habits, 'Read')).toBe(false)
  })
  it('lets a habit keep its own name when editing', () => {
    expect(hasHabitName(habits, 'Gym', 'a')).toBe(false)
  })
})
