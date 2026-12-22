import { describe, expect, it } from 'vitest'
import { foldSameNames } from '../../src/lib/fold-names.js'

// D67 (user, 2026-12-13): after a merge, live habits (and live custom categories of one kind) whose names are the same
// ignoring capitals and end spaces become one. The oldest is kept; the others are soft-deleted; ticks and money rows follow.
const NOW = '2026-12-20T10:00:00.000Z'
const T = (d, h = 8) => `2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`
const habit = (id, name, created, extra = {}) => ({ id, name, start_date: '2026-01-01', end_date: '2027-12-31', created_at: T(created), updated_at: T(created), deleted_at: null, ...extra })
const tick = (id, habitId, date, created, extra = {}) => ({ id, habit_id: habitId, date, done: true, created_at: T(created), updated_at: T(created), deleted_at: null, ...extra })
const cat = (id, name, kind, created, extra = {}) => ({ id, name, kind, created_at: T(created), updated_at: T(created), deleted_at: null, ...extra })
const money = (id, category, kind, created) => ({ id, category, kind, amount_minor: 100, currency: 'BDT', description: '', occurred_at: T(created), created_at: T(created), updated_at: T(created), deleted_at: null })
const run = (rows) => foldSameNames({ habits: [], habit_logs: [], categories: [], money: [], ...rows }, NOW)

describe('foldSameNames, habits', () => {
  it('does nothing when no names match', () => {
    const out = run({ habits: [habit('a', 'Gym', 1), habit('b', 'Gym2', 2)] })
    expect(out.joined).toBe(0)
    expect(out.habits).toEqual([])
  })
  it('keeps the oldest habit and soft-deletes the other, whatever the case or end spaces', () => {
    const out = run({ habits: [habit('a', 'Walk', 1), habit('b', ' WALK ', 2)] })
    expect(out.joined).toBe(1)
    expect(out.habits).toEqual([habit('b', ' WALK ', 2, { updated_at: NOW, deleted_at: NOW })])
  })
  it('keeps the habit with the smaller id when created_at is equal', () => {
    const out = run({ habits: [habit('b', 'Walk', 1), habit('a', 'walk', 1)] })
    expect(out.habits.map((h) => h.id)).toEqual(['b'])
  })
  it('joins three habits into the oldest', () => {
    const out = run({ habits: [habit('c', 'walk', 3), habit('a', 'Walk', 1), habit('b', 'WALK', 2)] })
    expect(out.joined).toBe(2)
    expect(out.habits.map((h) => h.id).sort()).toEqual(['b', 'c'])
  })
  it('ignores a deleted habit', () => {
    const out = run({ habits: [habit('a', 'Walk', 1), habit('b', 'walk', 2, { deleted_at: T(3) })] })
    expect(out.joined).toBe(0)
  })
  it('moves a tick of the removed habit to the kept habit', () => {
    const out = run({ habits: [habit('a', 'Walk', 1), habit('b', 'walk', 2)], habit_logs: [tick('t1', 'b', '2026-12-05', 3)] })
    expect(out.habit_logs).toEqual([tick('t1', 'a', '2026-12-05', 3, { updated_at: NOW })])
  })
  it('keeps the newer tick when both habits have one for the same day (D39: newest update wins)', () => {
    const habits = [habit('a', 'Walk', 1), habit('b', 'walk', 2)]
    const newerOnLoser = run({ habits, habit_logs: [tick('k', 'a', '2026-12-05', 3, { done: true }), tick('l', 'b', '2026-12-05', 4, { done: false })] })
    expect(newerOnLoser.habit_logs).toEqual([tick('k', 'a', '2026-12-05', 3, { done: false, updated_at: NOW })])
    const newerOnKept = run({ habits, habit_logs: [tick('k', 'a', '2026-12-05', 5, { done: true }), tick('l', 'b', '2026-12-05', 4, { done: false })] })
    expect(newerOnKept.habit_logs).toEqual([])
  })
  it('does not move a deleted tick', () => {
    const out = run({ habits: [habit('a', 'Walk', 1), habit('b', 'walk', 2)], habit_logs: [tick('t1', 'b', '2026-12-05', 3, { deleted_at: T(4) })] })
    expect(out.habit_logs).toEqual([])
  })
})

// D70 (user, 2026-12-13): the kept habit covers the dates of every habit joined into it.
describe('foldSameNames, habit dates', () => {
  const dated = (id, name, created, start, end) => habit(id, name, created, { start_date: start, end_date: end })
  it('widens the kept habit to the earliest start and the latest end and counts only the removed habit as joined', () => {
    const out = run({ habits: [dated('a', 'Walk', 1, '2026-12-05', '2026-12-15'), dated('b', 'walk', 2, '2026-12-10', '2026-12-25')] })
    const kept = out.habits.find((h) => h.id === 'a')
    expect(kept).toMatchObject({ start_date: '2026-12-05', end_date: '2026-12-25', updated_at: NOW, deleted_at: null })
    expect(out.habits.find((h) => h.id === 'b').deleted_at).toBe(NOW)
    expect(out.joined).toBe(1)
  })
  it('leaves the kept habit alone when it already covers the other one', () => {
    const out = run({ habits: [dated('a', 'Walk', 1, '2026-12-01', '2026-12-30'), dated('b', 'walk', 2, '2026-12-10', '2026-12-25')] })
    expect(out.habits.map((h) => h.id)).toEqual(['b'])
  })
  it('covers three habits', () => {
    const out = run({ habits: [dated('a', 'Walk', 1, '2026-12-10', '2026-12-15'), dated('b', 'walk', 2, '2026-12-05', '2026-12-12'), dated('c', 'WALK', 3, '2026-12-08', '2026-12-30')] })
    expect(out.habits.find((h) => h.id === 'a')).toMatchObject({ start_date: '2026-12-05', end_date: '2026-12-30' })
    expect(out.joined).toBe(2)
  })
})

describe('foldSameNames, categories', () => {
  it('joins custom categories of one kind and renames their money rows to the kept spelling', () => {
    const out = run({
      categories: [cat('c1', 'Coffee', 'expense', 1), cat('c2', 'coffee', 'expense', 2)],
      money: [money('m1', 'coffee', 'expense', 3), money('m2', 'Coffee', 'expense', 4)],
    })
    expect(out.joined).toBe(1)
    expect(out.categories).toEqual([cat('c2', 'coffee', 'expense', 2, { updated_at: NOW, deleted_at: NOW })])
    expect(out.money).toEqual([{ ...money('m1', 'Coffee', 'expense', 3), updated_at: NOW }])
  })
  it('keeps income and expense categories with the same name apart', () => {
    const out = run({
      categories: [cat('c1', 'Gift', 'expense', 1), cat('c2', 'gift', 'income', 2)],
      money: [money('m1', 'gift', 'income', 3)],
    })
    expect(out.joined).toBe(0)
    expect(out.money).toEqual([])
  })
  it('does not touch money rows of the other kind', () => {
    const out = run({
      categories: [cat('c1', 'Gift', 'expense', 1), cat('c2', 'gift', 'expense', 2)],
      money: [money('m1', 'gift', 'income', 3)],
    })
    expect(out.money).toEqual([])
  })
})

describe('foldSameNames, running it again', () => {
  it('finds nothing more to join once the result is applied', () => {
    const habits = [habit('a', 'Walk', 1), habit('b', 'walk', 2)]
    const logs = [tick('t1', 'b', '2026-12-05', 3)]
    const first = run({ habits, habit_logs: logs })
    const applied = habits.map((h) => first.habits.find((x) => x.id === h.id) ?? h)
    const second = run({ habits: applied, habit_logs: [first.habit_logs[0]] })
    expect(second.joined).toBe(0)
    expect(second.habits).toEqual([])
    expect(second.habit_logs).toEqual([])
  })
})
