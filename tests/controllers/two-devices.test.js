import 'fake-indexeddb/auto'
import { readFileSync } from 'node:fs'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { startFromFile } from '../../src/controllers/actions.js'
import { localDate } from '../../src/lib/date.js'
import { exportAll } from '../../src/controllers/export.js'
import { addHabit, setTick } from '../../src/controllers/habits.js'
import { importFile } from '../../src/controllers/import.js'
import { editEntry } from '../../src/controllers/money.js'
import { addNote, deleteNote, editNote } from '../../src/controllers/notes.js'
import { listSnapshots, restoreSnapshot, takeSnapshot } from '../../src/controllers/snapshot.js'
import { addTask, setDone } from '../../src/controllers/tasks.js'
import { add, list, update } from '../../src/models/repo.js'
import { db, USER_TABLES } from '../../src/models/schema.js'

// One database plays both devices: `on` puts a device's data in, runs the step and keeps what comes out.
const wipe = () => Promise.all(USER_TABLES.map((t) => db[t].clear()))
const tick = () => new Promise((r) => setTimeout(r, 3)) // edits on two devices never share a millisecond here
const device = () => ({ data: Object.fromEntries(USER_TABLES.map((t) => [t, []])) })
async function on(d, step = async () => {}) {
  await wipe()
  for (const t of USER_TABLES) await db[t].bulkAdd(d.data[t])
  await tick()
  const out = await step()
  const file = await exportAll()
  d.data = file.data
  d.file = JSON.stringify(file)
  return out
}
const bodies = (d) => d.data.notes.filter((n) => n.deleted_at === null).map((n) => n.body).sort()
const byId = (d) => [...d.data.notes].sort((a, b) => (a.id < b.id ? -1 : 1))

let phone, pc, id
beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  phone = device()
  pc = device()
  id = (await on(phone, () => addNote({ title: 'Plan', body: 'first' }))).note.id
  await on(pc, () => importFile(phone.file))
})
const edit = (d, body) => on(d, () => editNote(id, { body }))

describe('the same note edited on both devices keeps both versions (D100)', () => {
  it('keeps both and says so, whichever device imports', async () => {
    await edit(phone, 'phone text')
    await edit(pc, 'pc text')
    const { message } = await on(phone, () => startFromFile(pc.file))
    expect(message).toContain('Kept both versions of 1 note edited on two devices.')
    expect(bodies(phone)).toEqual(['pc text', 'phone text'])
    await on(pc, () => importFile(phone.file))
    expect(byId(pc)).toEqual(byId(phone))
  })
  it('makes one copy, not two, when each device imports the other’s file', async () => {
    await edit(phone, 'phone text')
    await edit(pc, 'pc text')
    const before = phone.file
    await on(phone, () => importFile(pc.file))
    await on(pc, () => importFile(before))
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['pc text', 'phone text'])
    expect(byId(pc)).toEqual(byId(phone))
  })
  it('makes no new copy when the same file is imported again, even after the copy was deleted', async () => {
    await edit(phone, 'phone text')
    await edit(pc, 'pc text')
    await on(phone, () => importFile(pc.file))
    const copy = phone.data.notes.find((n) => n.id !== id)
    await on(phone, () => deleteNote(copy.id))
    const out = await on(phone, () => importFile(pc.file))
    expect(out.keptBoth).toBe(0)
    expect(bodies(phone)).toHaveLength(1)
  })
  it('keeps a copy of each of two notes whose edits share a millisecond', async () => {
    const other = (await on(phone, () => addNote({ body: 'second' }))).note.id
    await on(pc, () => importFile(phone.file))
    for (const [d, who] of [[phone, 'phone'], [pc, 'pc']]) {
      await on(d, async () => {
        await editNote(id, { body: `${who} 1` })
        await editNote(other, { body: `${who} 2` })
      })
      const at = d.data.notes.map((n) => n.updated_at).sort().at(-1)
      for (const n of d.data.notes) n.updated_at = at
      await on(d)
    }
    const before = phone.file
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['pc 1', 'pc 2', 'phone 1', 'phone 2'])
    // Each device made its copies alone, and still takes the other's file.
    await on(pc, () => importFile(before))
    await on(pc, () => importFile(phone.file))
    expect(byId(pc)).toEqual(byId(phone))
  })
  it('does not copy when only one device edited, however often, or when both typed the same', async () => {
    for (const body of ['a', 'b', 'c']) await edit(pc, body)
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['c'])
    await edit(phone, 'same')
    await edit(pc, 'same')
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['same'])
  })
  it('a delete against an edit still follows the newest (D39)', async () => {
    await edit(phone, 'phone text')
    await on(pc, () => deleteNote(id))
    const out = await on(phone, () => importFile(pc.file))
    expect(out.keptBoth).toBe(0)
    expect(bodies(phone)).toEqual([])
  })
  it('a version 1 file still follows the newest edit, because it does not say what was edited where (D39)', async () => {
    await edit(phone, 'phone text')
    await edit(pc, 'pc text')
    const old = JSON.parse(pc.file)
    old.schema_version = 1
    for (const n of old.data.notes) delete n.history
    await on(phone, () => importFile(JSON.stringify(old)))
    expect(bodies(phone)).toEqual(['pc text'])
  })
})

describe('a restore counts as the newest change (D99)', () => {
  const copyThen = async (step) => {
    await takeSnapshot(new Date(2026, 11, 8))
    await tick()
    await step()
  }
  it('a deleted note that was restored survives an import from a device that has the delete', async () => {
    await on(phone, () => copyThen(() => deleteNote(id)))
    await on(pc, () => importFile(phone.file))
    await on(phone, () => restoreSnapshot('2026-12-08'))
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['first'])
    await on(pc, () => importFile(phone.file))
    expect(bodies(pc)).toEqual(['first'])
  })
  it('an edit undone by a restore stays undone, for every kind of entry', async () => {
    let task
    await on(phone, async () => {
      task = await add('tasks', { title: 'Rent', due: '2027-01-05T04:00:00.000Z', done: false })
      await copyThen(async () => {
        await update('tasks', task.id, { title: 'Wrong' })
        await editNote(id, { body: 'wrong' })
      })
    })
    await on(pc, () => importFile(phone.file))
    await on(phone, () => restoreSnapshot('2026-12-08'))
    const out = await on(phone, () => importFile(pc.file))
    expect(out.keptBoth).toBe(0)
    expect(bodies(phone)).toEqual(['first'])
    expect(phone.data.tasks.map((t) => t.title)).toEqual(['Rent'])
  })
  it('a note missing from the current data also counts as new, so a delete elsewhere does not win', async () => {
    await on(phone, () => copyThen(() => db.notes.clear()))
    await on(pc, () => deleteNote(id))
    await on(phone, () => restoreSnapshot('2026-12-08'))
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['first'])
  })
  it('leaves an entry the restore did not change as it was, so a newer edit elsewhere still arrives', async () => {
    const before = phone.data.notes
    await on(phone, () => copyThen(() => addNote({ body: 'later' })))
    await on(phone, () => restoreSnapshot('2026-12-08'))
    expect(phone.data.notes).toEqual(before)
    await edit(pc, 'pc text')
    await on(phone, () => importFile(pc.file))
    expect(bodies(phone)).toEqual(['pc text'])
  })
})

// D103: a change is always later than the version it was made from, also on a device whose clock is behind.
describe('a device clock that is 3 minutes slow (D103)', () => {
  // Tomorrow, because a new entry never gets an earlier creation time than the last one: only the phone may be behind.
  const NOON = new Date().setHours(36, 0, 0, 0)
  const DAY = localDate(new Date(NOON))
  const clock = (d) => vi.setSystemTime(d === phone ? NOON - 180_000 : NOON)
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: NOON }))
  afterEach(() => vi.useRealTimers())

  it.each([
    ['a note edit', 'notes', async () => (await addNote({ body: 'pc' })).note.id, (id) => editNote(id, { body: 'pc again' }), (id) => editNote(id, { body: 'phone' }), { body: 'phone' }],
    ['a to-do tick', 'tasks', async () => (await addTask({ title: 'Rent', day: DAY, time: '18:00' })).task.id, (id) => update('tasks', id, { title: 'Rent!' }), (id) => setDone(id, true), { done: true, title: 'Rent!' }],
    ['a money edit', 'money', async () => (await add('money', { kind: 'expense', amount_minor: 500, currency: 'USD', description: '', category: 'food', occurred_at: new Date(NOON).toISOString() })).id, (id) => update('money', id, { description: 'pc' }), (id) => editEntry(id, { amount: '9' }), { amount_minor: 900, description: 'pc' }],
    ['a habit untick', 'habit_logs', async () => {
      const { habit } = await addHabit({ name: 'Gym', start_date: DAY })
      await setTick(habit.id, DAY, true, DAY)
      return (await list('habit_logs'))[0].id
    }, (id) => update('habit_logs', id, { done: true }), async () => setTick((await list('habits'))[0].id, DAY, false, DAY), { done: false }],
    ['a delete', 'notes', async () => (await addNote({ body: 'pc' })).note.id, (id) => editNote(id, { body: 'pc again' }), (id) => deleteNote(id), { deleted_at: expect.any(String) }],
  ])('%s made on it is not lost', async (_name, table, make, change, changeOnPhone, expected) => {
    const row = (d) => d.data[table].find((r) => r.id === made)
    const run = (d, step) => (clock(d), on(d, step))
    const made = await run(pc, make)
    await run(pc, () => change(made))
    await run(phone, () => importFile(pc.file))
    await run(phone, () => changeOnPhone(made))
    const out = await run(pc, () => importFile(phone.file))
    expect(row(pc)).toMatchObject(expected)
    expect(out.keptBoth).toBe(0) // it grew from the PC's version, so it is one note
    await run(phone, () => importFile(pc.file))
    expect(row(phone)).toMatchObject(expected)
  })
})

it('edits on two devices that are both behind the note still get different times, so both versions are kept (D100, D103)', async () => {
  const ahead = new Date(Date.now() + 86_400_000).toISOString() // saved while a clock was a day ahead
  for (const d of [phone, pc]) d.data.notes[0].updated_at = ahead
  const random = vi.spyOn(Math, 'random').mockReturnValue(0.2)
  await edit(phone, 'phone text')
  random.mockReturnValue(0.7)
  await edit(pc, 'pc text')
  random.mockRestore()
  const before = phone.file
  expect((await on(phone, () => importFile(pc.file))).keptBoth).toBe(1)
  await on(pc, () => importFile(before))
  expect(bodies(phone)).toEqual(['pc text', 'phone text'])
  expect(byId(pc)).toEqual(byId(phone))
})

describe('copies dated after today (D99)', () => {
  it('do not push out the copy a restore takes, now or after an import', async () => {
    const now = new Date()
    const ahead = (d) => new Date(now.getFullYear(), now.getMonth(), now.getDate() + d, 12)
    for (let d = 1; d <= 7; d++) await takeSnapshot(ahead(d))
    await takeSnapshot(now)
    await add('notes', { body: 'current' })
    await restoreSnapshot(localDate(ahead(1)), now)
    await importFile(phone.file)
    const [copy] = (await listSnapshots()).filter((s) => s.id.length > 10)
    await restoreSnapshot(copy.id)
    expect((await list('notes')).map((n) => n.body)).toContain('current')
  })
})

describe('backup format version 2', () => {
  it('imports a version 1 file with no entry lost', async () => {
    const text = readFileSync(new URL('../fixtures/export-v1.json', import.meta.url), 'utf8')
    await wipe()
    await importFile(text)
    for (const [t, rows] of Object.entries(JSON.parse(text).data)) expect(await db[t].count(), t).toBe(rows.length)
  })
  it('refuses a history that is not a list of times', async () => {
    const file = JSON.parse(phone.file)
    file.data.notes[0].history = ['yesterday']
    await expect(importFile(JSON.stringify(file))).rejects.toMatchObject({ reason: 'invalid_entry' })
  })
})
