import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addTask, deleteTask, editTask, loadTasks, setDone } from '../../src/controllers/tasks.js'
import { getMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

const NOW = new Date(2026, 11, 10, 12, 0) // 10 Dec 2026, 12:00 local
const base = { title: 'Pay rent', day: '2026-12-10', time: '09:00' }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

// Each rejected case returns its own stable reason; the screen turns it into a message (D42, rule 4).
describe('addTask', () => {
  it('saves the title and the due time in UTC, not done, and marks the backup pending', async () => {
    const out = await addTask(base)
    expect(out.status).toBe('saved')
    expect(out.task).toMatchObject({ title: 'Pay rent', due: new Date(2026, 11, 10, 9, 0).toISOString(), done: false })
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it.each([[''], ['   ']])('rejects a blank title %j', async (title) => {
    expect(await addTask({ ...base, title })).toEqual({ status: 'rejected', reason: 'blank_title' })
    expect(await db.tasks.count()).toBe(0)
  })
  it('rejects a missing title field', async () => {
    expect(await addTask({ ...base, title: undefined })).toEqual({ status: 'rejected', reason: 'blank_title' })
  })
  it.each([
    [{ day: '' }, 'missing_date'],
    [{ day: undefined }, 'missing_date'],
    [{ time: '' }, 'missing_time'],
    [{ time: undefined }, 'missing_time'],
    [{ day: '2026-02-30' }, 'bad_date'],
    [{ time: '24:00' }, 'bad_time'],
  ])('rejects %j with %s and saves nothing', async (patch, reason) => {
    expect(await addTask({ ...base, ...patch })).toEqual({ status: 'rejected', reason })
    expect(await db.tasks.count()).toBe(0)
  })
  it('accepts a due time that is already past', async () => {
    expect((await addTask({ ...base, day: '2020-01-01' })).status).toBe('saved')
  })
})

describe('editTask', () => {
  it('changes the title and the due time and sets updated_at', async () => {
    const { task } = await addTask(base)
    const out = await editTask(task.id, { title: 'Pay the rent', day: '2026-12-11', time: '18:30' })
    expect(out.status).toBe('saved')
    expect(out.task).toMatchObject({ title: 'Pay the rent', due: new Date(2026, 11, 11, 18, 30).toISOString() })
    expect(out.task.updated_at >= task.updated_at).toBe(true)
  })
  it('changes only what is given', async () => {
    const { task } = await addTask(base)
    expect((await editTask(task.id, { time: '10:15' })).task.due).toBe(new Date(2026, 11, 10, 10, 15).toISOString())
    expect((await editTask(task.id, { title: 'x' })).task.due).toBe(new Date(2026, 11, 10, 10, 15).toISOString())
  })
  it('rejects blank, missing and bad values and changes nothing', async () => {
    const { task } = await addTask(base)
    expect(await editTask(task.id, { title: ' ' })).toEqual({ status: 'rejected', reason: 'blank_title' })
    expect(await editTask(task.id, { day: '' })).toEqual({ status: 'rejected', reason: 'missing_date' })
    expect(await editTask(task.id, { time: '' })).toEqual({ status: 'rejected', reason: 'missing_time' })
    expect(await editTask(task.id, { day: '2026-13-01' })).toEqual({ status: 'rejected', reason: 'bad_date' })
    expect(await editTask(task.id, { time: '99:99' })).toEqual({ status: 'rejected', reason: 'bad_time' })
    expect((await db.tasks.get(task.id)).title).toBe('Pay rent')
  })
  it('keeps done as it was, and a moved due time makes a late item pending again', async () => {
    const { task } = await addTask({ ...base, day: '2026-12-01' })
    expect((await loadTasks(NOW)).tasks[0].status).toBe('not_done')
    await editTask(task.id, { day: '2026-12-12' })
    expect((await loadTasks(NOW)).tasks[0].status).toBe('pending')
    await setDone(task.id, true)
    await editTask(task.id, { title: 'new' })
    expect((await db.tasks.get(task.id)).done).toBe(true)
  })
  it('says so when the to-do no longer exists', async () => {
    const { task } = await addTask(base)
    await deleteTask(task.id)
    expect(await editTask(task.id, { title: 'x' })).toEqual({ status: 'rejected', reason: 'no_task' })
  })
})

describe('setDone', () => {
  it('ticks and unticks, also a not-done item (D22)', async () => {
    const { task } = await addTask({ ...base, day: '2026-12-01' })
    expect((await loadTasks(NOW)).tasks[0].status).toBe('not_done')
    expect(await setDone(task.id, true)).toMatchObject({ status: 'saved' })
    expect((await loadTasks(NOW)).tasks[0].status).toBe('done')
    await setDone(task.id, false)
    expect((await loadTasks(NOW)).tasks[0].status).toBe('not_done')
  })
  it('writes nothing when the value is already set', async () => {
    const { task } = await addTask(base)
    const before = (await db.tasks.get(task.id)).updated_at
    await setDone(task.id, false)
    expect((await db.tasks.get(task.id)).updated_at).toBe(before)
  })
  it('says so when the to-do no longer exists', async () => {
    const { task } = await addTask(base)
    await deleteTask(task.id)
    expect(await setDone(task.id, true)).toEqual({ status: 'rejected', reason: 'no_task' })
  })
})

describe('deleteTask', () => {
  it('soft deletes: the row stays, the list hides it (core rule 6)', async () => {
    const { task } = await addTask(base)
    expect(await deleteTask(task.id)).toEqual({ status: 'deleted' })
    expect((await db.tasks.get(task.id)).deleted_at).not.toBeNull()
    expect((await loadTasks(NOW)).tasks).toHaveLength(0)
  })
  it('says so when the to-do no longer exists', async () => {
    const { task } = await addTask(base)
    await deleteTask(task.id)
    expect(await deleteTask(task.id)).toEqual({ status: 'rejected', reason: 'no_task' })
  })
})

describe('loadTasks', () => {
  it('returns the list ordered pending, not done, done, each with its status, and the reminder count', async () => {
    const a = await addTask({ ...base, title: 'late', day: '2026-12-01' }) // not done
    const b = await addTask({ ...base, title: 'today', time: '09:00' }) // pending, due now or earlier
    await addTask({ ...base, title: 'future', day: '2026-12-20' }) // pending, not due yet
    const d = await addTask({ ...base, title: 'finished', day: '2026-12-09' })
    await setDone(d.task.id, true)
    const out = await loadTasks(NOW)
    expect(out.tasks.map((t) => [t.title, t.status])).toEqual([
      ['today', 'pending'],
      ['future', 'pending'],
      ['late', 'not_done'],
      ['finished', 'done'],
    ])
    expect(out.reminder).toBe(1)
    expect(a.status && b.status).toBe('saved')
  })
  it('is empty with no to-dos', async () => {
    expect(await loadTasks(NOW)).toEqual({ tasks: [], reminder: 0 })
  })
})
