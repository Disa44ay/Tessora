import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addEntry } from '../../src/controllers/money.js'
import { addHabit, deleteHabit, setTick } from '../../src/controllers/habits.js'
import { addNote } from '../../src/controllers/notes.js'
import { loadUsage } from '../../src/controllers/usage.js'
import { localDate } from '../../src/lib/date.js'
import { olderVersion } from '../../src/lib/note-history.js'
import { setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

const today = localDate(new Date())
const daysAgo = (n) => {
  const d = new Date(`${today}T12:00:00`)
  d.setDate(d.getDate() - n)
  return d.toISOString()
}
const note = (id, created_at) => ({ id, title: '', body: 'x', created_at, updated_at: created_at, deleted_at: null })

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setMeta('currency', 'BDT')
})

// ROADMAP Task 9: gate stats match a hand count. Rows from every table count, including soft-deleted ones.
describe('loadUsage', () => {
  it('is 0 of 14 with no data', async () => {
    expect(await loadUsage(today)).toEqual({ used: 0, window: 14 })
  })

  it('counts today once for rows from several tables', async () => {
    const h = (await addHabit({ name: 'Gym', start_date: '2026-01-01', end_date: '2027-12-31' })).habit
    await setTick(h.id, today, true, today)
    await addEntry({ kind: 'expense', amount: '5', day: today })
    await addNote({ title: '', body: 'hello' })
    expect(await loadUsage(today)).toEqual({ used: 1, window: 14 })
  })

  it('counts rows by their own created_at, with the day 14 and day 15 edges', async () => {
    await db.notes.bulkAdd([note('a', daysAgo(0)), note('b', daysAgo(5)), note('c', daysAgo(13)), note('d', daysAgo(14)), note('e', daysAgo(30))])
    expect(await loadUsage(today)).toEqual({ used: 3, window: 14 })
  })

  it('still counts a day whose only row was deleted, because it was a day of use', async () => {
    const h = (await addHabit({ name: 'Gym', start_date: '2026-01-01', end_date: '2027-12-31' })).habit
    await deleteHabit(h.id)
    expect((await loadUsage(today)).used).toBe(1)
  })

  it('counts rows brought in by an import by the creation day they carry, not the import day', async () => {
    await db.notes.add(note('old', daysAgo(40)))
    expect((await loadUsage(today)).used).toBe(0)
  })
})

// D66, D100: the older version kept of a note edited on two devices is not a new entry, and its creation time is made up.
it('does not count the kept version of a note as a day of use (D100)', async () => {
  const note = { id: 'a', created_at: '2026-12-31T12:00:00.000Z', updated_at: new Date(2026, 11, 31, 0, 10).toISOString(), deleted_at: null, title: '', body: 'x' }
  const kept = olderVersion(note)
  expect(localDate(new Date(kept.created_at))).toBe('2026-12-30') // it falls on the day before
  await db.notes.bulkPut([note, kept])
  expect((await loadUsage('2026-12-31')).used).toBe(1)
})
