import { describe, expect, it } from 'vitest'
import { habitMessage, settingsMessage, tickMessage } from '../../src/lib/messages.js'

// D42: every accepted and rejected case has its own message. The wording is proposed and waits for the user's approval.
describe('habitMessage', () => {
  const cases = [
    [{ status: 'saved' }, 'add', 'Habit saved.'],
    [{ status: 'saved' }, 'edit', 'Habit updated.'],
    [{ status: 'deleted' }, 'delete', 'Habit deleted.'],
    [{ status: 'rejected', reason: 'blank_name' }, 'add', 'Enter a name for the habit.'],
    [{ status: 'rejected', reason: 'name_taken' }, 'add', 'You already have a habit with that name.'],
    [{ status: 'rejected', reason: 'end_before_start' }, 'add', 'The end date is before the start date.'],
    [{ status: 'rejected', reason: 'no_habit' }, 'edit', 'That habit no longer exists.'],
  ]
  it.each(cases)('%j (%s) says %j', (result, verb, text) => {
    expect(habitMessage(result, verb)).toBe(text)
  })
  it('gives every case a different message', () => {
    const texts = cases.map(([result, verb]) => habitMessage(result, verb))
    expect(new Set(texts).size).toBe(texts.length)
  })
})

describe('tickMessage', () => {
  it.each([
    [{ status: 'saved' }, '2026-12-03', true, 'Ticked 2026-12-03.'],
    [{ status: 'saved' }, '2026-12-03', false, 'Unticked 2026-12-03.'],
    [{ status: 'rejected', reason: 'future_day' }, '2026-12-11', true, 'You cannot tick a day that has not come yet.'],
    [{ status: 'rejected', reason: 'outside_dates' }, '2026-12-01', true, 'That day is outside this habit’s dates.'],
    [{ status: 'rejected', reason: 'no_habit' }, '2026-12-01', true, 'That habit no longer exists.'],
  ])('%j says %j', (result, day, done, text) => {
    expect(tickMessage(result, day, done)).toBe(text)
  })
})

describe('settingsMessage', () => {
  it.each([
    [{ status: 'saved', country: 'Bangladesh', currency: 'BDT' }, 'Country set to Bangladesh. New entries use BDT.'],
    [{ status: 'unchanged', country: 'Bangladesh', currency: 'BDT' }, 'The country is already Bangladesh.'],
    [{ status: 'rejected', reason: 'unknown_country' }, 'Choose a country from the list.'],
  ])('%j says %j', (result, text) => {
    expect(settingsMessage(result)).toBe(text)
  })
})
