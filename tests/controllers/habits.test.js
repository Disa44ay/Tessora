import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addHabit, deleteHabit, editHabit, firstTickDate, loadMonth, setTick } from '../../src/controllers/habits.js'
import { statsFor } from '../../src/lib/habit-stats.js'
import { db } from '../../src/models/schema.js'
import { add } from '../../src/models/repo.js'
import { getMeta } from '../../src/models/meta.js'

const TODAY = '2026-12-10'
const dates = { start_date: '2026-01-01' } // a habit needs a start date and has no end date (user, 2026-12-26)

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

// Each rejected case returns its own stable reason; the screen turns it into a message later (D42, rule 4).
// User, 2026-12-26: a habit needs a start date and has no end date. Its own stable reason for a missing start.
describe('required start date', () => {
  it('refuses a habit with no start date and saves nothing', async () => {
    expect(await addHabit({ name: 'Gym', start_date: null })).toEqual({ status: 'rejected', reason: 'no_start_date' })
    expect(await db.habits.count()).toBe(0)
  })
  it('refuses an edit that clears the start date and leaves the habit as it was', async () => {
    const { habit } = await addHabit({ name: 'Gym', start_date: '2026-12-01' })
    expect(await editHabit(habit.id, { start_date: '' })).toEqual({ status: 'rejected', reason: 'no_start_date' })
    expect((await db.habits.get(habit.id)).start_date).toBe('2026-12-01')
  })
})

describe('addHabit', () => {
  it('saves a habit and marks the backup pending', async () => {
    const out = await addHabit({ name: 'Gym', ...dates })
    expect(out.status).toBe('saved')
    expect(out.habit.name).toBe('Gym')
    expect(await db.habits.count()).toBe(1)
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it.each([[''], ['   ']])('rejects a blank name %j', async (name) => {
    expect(await addHabit({ name, ...dates })).toEqual({ status: 'rejected', reason: 'blank_name' })
    expect(await db.habits.count()).toBe(0)
  })
  // D67: a case or space variant is the same name; a different name such as Gym2 is allowed.
  it.each([['Gym'], ['gym'], ['GYm'], [' Gym ']])('rejects a second habit named %j', async (name) => {
    await addHabit({ name: 'Gym', ...dates })
    expect(await addHabit({ name, ...dates })).toEqual({ status: 'rejected', reason: 'name_taken' })
    expect(await db.habits.count()).toBe(1)
  })
  it('allows Gym2 beside Gym', async () => {
    await addHabit({ name: 'Gym', ...dates })
    expect((await addHabit({ name: 'Gym2', ...dates })).status).toBe('saved')
  })
  it('lets a deleted habit name be used again', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await deleteHabit(habit.id)
    expect((await addHabit({ name: 'Gym', ...dates })).status).toBe('saved')
  })
})

describe('editHabit', () => {
  it('changes the name and dates and sets updated_at', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    const out = await editHabit(habit.id, { name: 'Run', start_date: '2026-12-01' })
    expect(out.status).toBe('saved')
    expect(out.habit).toMatchObject({ name: 'Run', start_date: '2026-12-01' })
    expect(out.habit.updated_at >= habit.updated_at).toBe(true)
  })
  it('keeps the same name without a name_taken error', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    expect((await editHabit(habit.id, { end_date: '2026-12-31' })).status).toBe('saved')
    expect((await editHabit(habit.id, { name: 'Gym' })).status).toBe('saved')
  })
  it('lets a habit change only the case of its own name (D67)', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    expect((await editHabit(habit.id, { name: 'GYM' })).status).toBe('saved')
  })
  it('rejects renaming a habit to a case variant of another habit (D67)', async () => {
    await addHabit({ name: 'Gym', ...dates })
    const { habit } = await addHabit({ name: 'Gym2', ...dates })
    expect(await editHabit(habit.id, { name: 'gym' })).toEqual({ status: 'rejected', reason: 'name_taken' })
  })
  it('rejects a blank name and a taken name', async () => {
    const { habit } = await addHabit({ name: 'Gym', start_date: '2026-12-05' })
    await addHabit({ name: 'Run', ...dates })
    expect(await editHabit(habit.id, { name: ' ' })).toEqual({ status: 'rejected', reason: 'blank_name' })
    expect(await editHabit(habit.id, { name: 'Run' })).toEqual({ status: 'rejected', reason: 'name_taken' })
  })
  it('says so when the habit no longer exists', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await deleteHabit(habit.id)
    expect(await editHabit(habit.id, { name: 'x' })).toEqual({ status: 'rejected', reason: 'no_habit' })
  })
})

describe('deleteHabit', () => {
  it('soft deletes: the row stays, the habit is hidden, its ticks stay stored', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await setTick(habit.id, '2026-12-03', true, TODAY)
    expect(await deleteHabit(habit.id)).toEqual({ status: 'deleted' })
    expect((await db.habits.get(habit.id)).deleted_at).not.toBeNull()
    expect(await db.habit_logs.count()).toBe(1)
    expect((await loadMonth(2026, 12)).habits).toHaveLength(0)
  })
  it('says so when the habit no longer exists', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await deleteHabit(habit.id)
    expect(await deleteHabit(habit.id)).toEqual({ status: 'rejected', reason: 'no_habit' })
  })
})

describe('setTick', () => {
  it('ticks today and a past day, and a tick survives a reload of the data', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    expect((await setTick(habit.id, TODAY, true, TODAY)).status).toBe('saved')
    expect((await setTick(habit.id, '2026-12-03', true, TODAY)).status).toBe('saved')
    const month = await loadMonth(2026, 12)
    expect([...month.ticks.get(habit.id)].sort()).toEqual(['2026-12-03', TODAY])
  })
  it('refuses a future day', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    expect(await setTick(habit.id, '2026-12-11', true, TODAY)).toEqual({ status: 'rejected', reason: 'future_day' })
    expect(await db.habit_logs.count()).toBe(0)
  })
  it('refuses a day before the start date, and accepts the days after it (no end date)', async () => {
    const { habit } = await addHabit({ name: 'Gym', start_date: '2026-12-05' })
    expect(await setTick(habit.id, '2026-12-04', true, TODAY)).toEqual({ status: 'rejected', reason: 'outside_dates' })
    expect(await setTick(habit.id, '2026-12-09', true, TODAY)).toMatchObject({ status: 'saved' })
  })
  it('unticks by setting done to false and keeps one row per day', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await setTick(habit.id, '2026-12-03', true, TODAY)
    expect(await setTick(habit.id, '2026-12-03', false, TODAY)).toMatchObject({ status: 'saved' })
    await setTick(habit.id, '2026-12-03', true, TODAY)
    expect(await db.habit_logs.count()).toBe(1)
    await setTick(habit.id, '2026-12-03', false, TODAY)
    expect((await loadMonth(2026, 12)).ticks.get(habit.id)?.size ?? 0).toBe(0)
  })
  it('does not write a row when unticking a day that was never ticked', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    expect((await setTick(habit.id, '2026-12-03', false, TODAY)).status).toBe('saved')
    expect(await db.habit_logs.count()).toBe(0)
  })
  it('says so when the habit no longer exists', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await deleteHabit(habit.id)
    expect(await setTick(habit.id, '2026-12-03', true, TODAY)).toEqual({ status: 'rejected', reason: 'no_habit' })
  })
  it('keeps an old tick stored but not counted after the dates change', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await setTick(habit.id, '2026-12-03', true, TODAY)
    await editHabit(habit.id, { start_date: '2026-12-05' })
    expect(await db.habit_logs.count()).toBe(1)
    const month = await loadMonth(2026, 12)
    expect(month.ticks.get(habit.id)?.has('2026-12-03') ?? false).toBe(false)
  })
})

describe('loadMonth', () => {
  it('returns only live habits and only ticks of this month', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    await setTick(habit.id, '2026-11-30', true, TODAY)
    await setTick(habit.id, '2026-12-01', true, TODAY)
    const month = await loadMonth(2026, 12)
    expect(month.days).toHaveLength(31)
    expect(month.habits.map((h) => h.name)).toEqual(['Gym'])
    expect([...month.ticks.get(habit.id)]).toEqual(['2026-12-01'])
  })
  // User, 2026-12-26: the grid shows a habit only from the month it starts; earlier months do not list it.
  it('leaves a habit out of the months before its start month and lists it from that month on', async () => {
    await add('habits', { name: 'Late', start_date: '2026-12-10' })
    await add('habits', { name: 'Old', ...dates })
    expect((await loadMonth(2026, 11)).habits.map((h) => h.name)).toEqual(['Old'])
    expect((await loadMonth(2026, 12)).habits.map((h) => h.name)).toEqual(['Late', 'Old'])
    expect((await loadMonth(2027, 1)).habits.map((h) => h.name)).toEqual(['Late', 'Old'])
  })
  // A row with no start date (old data) must stay visible so its Edit button can fix it; D55 blocks backups while it exists.
  it('still lists a habit that has no start date, in every month', async () => {
    await db.habits.add({ id: 'old', name: 'Old', start_date: null, created_at: '2026-01-01T08:00:00.000Z', updated_at: '2026-01-01T08:00:00.000Z', deleted_at: null })
    expect((await loadMonth(2026, 12)).habits.map((h) => h.name)).toEqual(['Old'])
    expect((await loadMonth(2020, 1)).habits.map((h) => h.name)).toEqual(['Old'])
  })
  it('lists a habit that starts on the last day of the month, and not one that starts the day after', async () => {
    await add('habits', { name: 'Edge', start_date: '2026-11-30' })
    await add('habits', { name: 'Next', start_date: '2026-12-01' })
    expect((await loadMonth(2026, 11)).habits.map((h) => h.name)).toEqual(['Edge'])
  })
  it('lists habits in the order they were created', async () => {
    await add('habits', { name: 'B', ...dates })
    await add('habits', { name: 'A', ...dates })
    expect((await loadMonth(2026, 12)).habits.map((h) => h.name)).toEqual(['B', 'A'])
  })
  // D39 merges rows by created_at, so two phones can each hold a row for the same habit and day.
  it('lets the newest row win when two rows exist for the same habit and day', async () => {
    const { habit } = await addHabit({ name: 'Gym', ...dates })
    const base = { habit_id: habit.id, date: '2026-12-03', deleted_at: null }
    await db.habit_logs.bulkAdd([
      { ...base, id: 'l1', done: true, created_at: '2026-12-03T01:00:00.000Z', updated_at: '2026-12-03T01:00:00.000Z' },
      { ...base, id: 'l2', done: false, created_at: '2026-12-03T02:00:00.000Z', updated_at: '2026-12-03T02:00:00.000Z' },
    ])
    expect((await loadMonth(2026, 12)).ticks.get(habit.id)?.size ?? 0).toBe(0)
  })
})

// User, 2026-12-30: a habit with no start date opens its edit box with the date of its earliest tick, so saving it as is keeps every tick counted.
describe('firstTickDate: the start the edit box suggests for a habit with no start date', () => {
  const stamp = (n) => `2026-12-0${n}T00:00:00.000Z`
  const log = (habit_id, date, extra = {}) => ({ id: `${habit_id}-${date}-${extra.n ?? 0}`, habit_id, date, done: true, created_at: stamp(1), updated_at: stamp(1), deleted_at: null, ...extra })
  const seed = async (rows) => { await db.habits.add({ id: 'h', name: 'Old', start_date: null, created_at: stamp(1), updated_at: stamp(1), deleted_at: null }); await db.habit_logs.bulkAdd(rows) }

  it('returns the earliest ticked day, even in an earlier month than the one on screen', async () => {
    await seed([log('h', '2026-12-12'), log('h', '2026-10-03'), log('h', '2026-11-20')])
    expect(await firstTickDate('h')).toBe('2026-10-03')
  })

  it('ignores unticked days, deleted logs and other habits', async () => {
    await seed([log('h', '2026-09-01', { done: false }), log('h', '2026-09-02', { deleted_at: stamp(2) }), log('other', '2026-09-03'), log('h', '2026-11-05')])
    expect(await firstTickDate('h')).toBe('2026-11-05')
  })

  it('uses the newest row when two rows hold one day (D39): an unticked newest row hides that day', async () => {
    await seed([log('h', '2026-10-01', { n: 1, updated_at: stamp(2), done: false }), log('h', '2026-10-01', { n: 2 }), log('h', '2026-10-09')])
    expect(await firstTickDate('h')).toBe('2026-10-09')
  })

  it('returns null when the habit has no ticked day', async () => {
    await seed([log('h', '2026-10-01', { done: false })])
    expect(await firstTickDate('h')).toBeNull()
    expect(await firstTickDate('nobody')).toBeNull()
  })
})

// D78, D79: Active Habits and the starter chips look at every live habit, whichever month is on screen.
describe('loadMonth, the figures on the Habits screen', () => {
  const figures = async (year, month) => {
    const r = await loadMonth(year, month)
    return statsFor(r.habits, r.ticks, r.days, TODAY).overall
  }
  it('returns every live habit beside the month list, and says which month it is', async () => {
    const { habit: gone } = await addHabit({ name: 'Gone', ...dates })
    await deleteHabit(gone.id)
    await addHabit({ name: 'Late', start_date: '2026-12-05' })
    await db.habits.put({ id: 'no-start', name: 'No start', start_date: null, created_at: '2999-01-01T00:00:00.000Z', updated_at: '2999-01-01T00:00:00.000Z', deleted_at: null }) // older data; the app no longer saves one
    const nov = await loadMonth(2026, 11)
    expect(nov.habits.map((h) => h.name)).toEqual(['No start'])
    expect(nov.live.map((h) => h.name)).toEqual(['Late', 'No start'])
    expect([nov.year, nov.month]).toEqual([2026, 11])
  })
  it('counts a past month whole, this month up to today, and nothing in a future month or for a habit with no start date', async () => {
    const { habit } = await addHabit({ name: 'Gym', start_date: '2026-11-21' })
    await db.habits.put({ id: 'no-start', name: 'No start', start_date: null, created_at: '2026-12-31T00:00:00.000Z', updated_at: '2026-12-31T00:00:00.000Z', deleted_at: null }) // older data; the app no longer saves one
    await setTick(habit.id, '2026-11-30', true, TODAY)
    await setTick(habit.id, '2026-12-01', true, TODAY)
    expect(await figures(2026, 11)).toEqual({ countable: 10, ticked: 1, percent: 10 })
    expect(await figures(2026, 12)).toEqual({ countable: 10, ticked: 1, percent: 10 })
    expect(await figures(2027, 1)).toEqual({ countable: 0, ticked: 0, percent: null })
  })
})

describe('a start year typed with too few digits', () => {
  it('is refused when adding and editing', async () => {
    const { habit } = await addHabit({ name: 'Read', start_date: '2026-12-30' })
    expect(await addHabit({ name: 'Walk', start_date: '0026-12-30' })).toEqual({ status: 'rejected', reason: 'bad_start_date' })
    expect(await editHabit(habit.id, { start_date: '0026-12-30' })).toEqual({ status: 'rejected', reason: 'bad_start_date' })
  })
})
