import { describe, expect, it } from 'vitest'
import { dueFromLocal, localParts, reminderCount, sortTasks, statusOf } from '../../src/lib/tasks.js'

const H = 3_600_000
const due = '2026-12-10T09:00:00.000Z'
const at = (ms) => new Date(Date.parse(due) + ms)
const task = (over) => ({ id: 'a', title: 't', due, done: false, ...over })

// D22: "not done" shows 24 hours after the due time if unticked. Computed, never stored.
describe('statusOf', () => {
  it('is pending before the due time and right up to 24 h after', () => {
    expect(statusOf(task(), at(-H))).toBe('pending')
    expect(statusOf(task(), at(0))).toBe('pending')
    expect(statusOf(task(), at(24 * H - 60_000))).toBe('pending') // 23 h 59 min
  })
  it('is not_done at exactly 24 h and after', () => {
    expect(statusOf(task(), at(24 * H))).toBe('not_done')
    expect(statusOf(task(), at(10 * 24 * H))).toBe('not_done')
  })
  it('is done when ticked, however late', () => {
    expect(statusOf(task({ done: true }), at(0))).toBe('done')
    expect(statusOf(task({ done: true }), at(48 * H))).toBe('done')
  })
})

// User, 2026-12-11: pending by earliest due first, then not done, then done.
describe('sortTasks', () => {
  const now = at(30 * H)
  it('puts pending first by earliest due, then not done, then done', () => {
    const list = [
      task({ id: 'done', done: true, due: '2026-12-11T00:00:00.000Z' }),
      task({ id: 'late2', due: '2026-12-10T10:00:00.000Z' }), // not done (more than 24 h before now)
      task({ id: 'p2', due: '2026-12-12T00:00:00.000Z' }),
      task({ id: 'p1', due: '2026-12-11T12:00:00.000Z' }),
      task({ id: 'late1', due: '2026-12-10T08:00:00.000Z' }),
    ]
    expect(sortTasks(list, now).map((t) => t.id)).toEqual(['p1', 'p2', 'late1', 'late2', 'done'])
  })
  it('does not change the list it is given', () => {
    const list = [task({ id: 'b', due: '2026-12-12T00:00:00.000Z' }), task({ id: 'a' })]
    sortTasks(list, at(0))
    expect(list.map((t) => t.id)).toEqual(['b', 'a'])
  })
})

// User, 2026-12-11: the reminder counts only pending to-dos that are due now or earlier. Not done ones are gone.
describe('reminderCount', () => {
  const now = at(2 * H)
  it('counts pending to-dos whose due time has come', () => {
    expect(reminderCount([task(), task({ id: 'b', due: '2026-12-10T10:00:00.000Z' })], now)).toBe(2)
  })
  it('counts a to-do due exactly now', () => {
    expect(reminderCount([task()], at(0))).toBe(1)
  })
  it('skips future, done and not-done to-dos', () => {
    const list = [
      task({ id: 'future', due: '2026-12-11T09:00:00.000Z' }),
      task({ id: 'done', done: true }),
      task({ id: 'gone', due: '2026-12-08T09:00:00.000Z' }),
    ]
    expect(reminderCount(list, now)).toBe(0)
  })
})

describe('dueFromLocal', () => {
  it('turns a local day and time into the stored UTC form with seconds at 00', () => {
    const iso = dueFromLocal('2026-12-10', '09:30')
    expect(iso).toBe(new Date(2026, 11, 10, 9, 30).toISOString())
    expect(iso).toMatch(/:00\.000Z$/)
  })
  it.each([
    [undefined, '09:00', 'missing_date'],
    ['', '09:00', 'missing_date'],
    ['2026-12-10', '', 'missing_time'],
    ['2026-12-10', undefined, 'missing_time'],
    ['2026-02-30', '09:00', 'bad_date'],
    ['10/12/2026', '09:00', 'bad_date'],
    ['2026-12-10', '25:00', 'bad_time'],
    ['2026-12-10', '9am', 'bad_time'],
    ['2026-12-10', '12:60', 'bad_time'],
  ])('rejects day %j time %j with %s', (day, time, reason) => {
    expect(dueFromLocal(day, time)).toEqual({ reason })
  })
})

describe('localParts', () => {
  it('gives back the local day and time for an edit form', () => {
    const iso = new Date(2026, 11, 10, 9, 5).toISOString()
    expect(localParts(iso)).toEqual({ day: '2026-12-10', time: '09:05' })
  })
  it('round trips with dueFromLocal', () => {
    const iso = dueFromLocal('2026-03-01', '23:59')
    const { day, time } = localParts(iso)
    expect(dueFromLocal(day, time)).toBe(iso)
  })
})
