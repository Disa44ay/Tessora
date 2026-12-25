import { describe, expect, it } from 'vitest'
import { canTick, combineDates, datesProblem, inHabitDates } from '../../src/lib/habits.js'
import { datesText } from '../../src/lib/messages.js'
import { tableProblems } from '../../src/lib/validate.js'

// User, 2026-12-26 (reverses D71): a habit has a start date and no end date. A stored end date from older data is ignored, never erased.
const habit = { start_date: '2026-12-10' }
const OLD = { start_date: '2026-12-10', end_date: '2026-12-15' }

describe('a habit counts from its start date on', () => {
  it('every day from the start date on is inside, and earlier days are not', () => {
    expect(inHabitDates(habit, '2026-12-09')).toBe(false)
    expect(inHabitDates(habit, '2026-12-10')).toBe(true)
    expect(inHabitDates(habit, '2027-03-01')).toBe(true)
  })

  it('an end date stored by older data is ignored: days after it still count', () => {
    expect(inHabitDates(OLD, '2026-12-20')).toBe(true)
    expect(canTick(OLD, '2026-12-20', '2026-12-25')).toBe(true)
  })

  it('a future day still cannot be ticked (D58)', () => {
    expect(canTick(habit, '2026-12-30', '2026-12-25')).toBe(false)
    expect(canTick(habit, '2026-12-09', '2026-12-25')).toBe(false)
  })
})

describe('saving a habit needs only a start date', () => {
  it('a start date is enough, and a missing one is refused with its own reason', () => {
    expect(datesProblem('2026-12-10')).toBe(null)
    expect(datesProblem('')).toBe('no_start_date')
    expect(datesProblem(undefined)).toBe('no_start_date')
  })
})

describe('joining two copies of a habit keeps the earliest start date', () => {
  it('returns the earlier start and no end date', () => {
    expect(combineDates({ start_date: '2026-12-10', end_date: '2026-12-31' }, { start_date: '2026-12-05' })).toEqual({ start_date: '2026-12-05' })
    expect(combineDates({ start_date: '2026-12-05' }, { start_date: '2026-12-10', end_date: '2026-12-31' })).toEqual({ start_date: '2026-12-05' })
  })
})

describe('the message after a merge changed a start date', () => {
  it('names the habit and its start date', () => {
    expect(datesText([{ name: 'Walk', start_date: '2026-12-05' }])).toBe('Walk now starts on 2026-12-05. You can edit its start date.')
  })
  it('for several habits points to the Habits screen', () => {
    expect(datesText([{ name: 'A' }, { name: 'B' }])).toBe('Start dates changed for 2 habits. You can edit them on the Habits screen.')
  })
  it('says nothing when no start date changed', () => {
    expect(datesText([])).toBe('')
  })
})

describe('validating habit rows', () => {
  const stamp = '2026-12-01T08:00:00.000Z'
  const row = (extra) => ({ id: 'h1', created_at: stamp, updated_at: stamp, deleted_at: null, name: 'Walk', start_date: '2026-12-10', ...extra })
  const check = (habits) => {
    const out = []
    tableProblems('habits', habits, out)
    return out
  }

  it('accepts a habit with no end date', () => {
    expect(check([row()])).toEqual([])
  })
  it('accepts an old habit whose end date is before its start date', () => {
    expect(check([row({ end_date: '2026-12-01' })])).toEqual([])
  })
  it('still refuses an end date that is not a date', () => {
    expect(check([row({ end_date: 'soon' })])).toHaveLength(1)
    expect(check([row({ end_date: '2026-13-45' })])).toHaveLength(1)
  })
  it('still refuses a habit with no start date', () => {
    expect(check([row({ start_date: undefined })])).toHaveLength(1)
  })
})
