import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { exportAll } from '../../src/controllers/export.js'
import { importFile, joinExisting } from '../../src/controllers/import.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

// D67 (user, 2026-12-13): an import joins live habits and custom categories whose names match ignoring capitals and end spaces.
// Two devices each made "Walk" and "Coffee" on their own; after the merge each name is one item and nothing is lost.
const T = (d, h = 8) => `2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`
const base = (id, created, extra = {}) => ({ id, created_at: T(created), updated_at: T(created), deleted_at: null, ...extra })
const habit = (id, name, created) => base(id, created, { name, start_date: '2026-01-01', end_date: '2027-12-31' })
const tick = (id, habitId, date, created, done = true) => base(id, created, { habit_id: habitId, date, done })
const cat = (id, name, kind, created) => base(id, created, { name, kind })
const spend = (id, category, created) => base(id, created, { kind: 'expense', amount_minor: 500, currency: 'BDT', description: id, category, occurred_at: T(created) })
const fileOf = (data) => JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: T(25), settings: { country: 'Bangladesh', currency: 'BDT' }, data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [], ...data } })

const phoneA = fileOf({
  habits: [habit('h-a', 'Walk', 1)],
  habit_logs: [tick('t-a1', 'h-a', '2026-12-05', 2), tick('t-a2', 'h-a', '2026-12-06', 3)],
  categories: [cat('c-a', 'Coffee', 'expense', 1)],
  money: [spend('m-a', 'Coffee', 3)],
})
const phoneB = fileOf({
  habits: [habit('h-b', 'walk', 4)],
  habit_logs: [tick('t-b1', 'h-b', '2026-12-06', 5, false), tick('t-b2', 'h-b', '2026-12-07', 6)],
  categories: [cat('c-b', 'coffee', 'expense', 4)],
  money: [spend('m-b', 'coffee', 6)],
})
const live = async (table) => (await db[table].toArray()).filter((r) => r.deleted_at === null)
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
beforeEach(wipe)

describe('joinExisting (D67, run when the app opens)', () => {
  const dupes = async () => {
    await db.habits.bulkAdd([habit('h-a', 'Walk', 1), habit('h-b', 'walk', 4)])
    await db.habit_logs.add(tick('t-b', 'h-b', '2026-12-07', 6))
  }
  it('joins same-name items already on the device and returns how many', async () => {
    await dupes()
    expect(await joinExisting()).toEqual({ joined: 1, datesChanged: [] })
    expect((await live('habits')).map((h) => h.id)).toEqual(['h-a'])
    expect((await live('habit_logs')).map((l) => l.habit_id)).toEqual(['h-a'])
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it('does nothing, and does not mark the backup pending, when no names match', async () => {
    await db.habits.add(habit('h-a', 'Walk', 1))
    await setMeta('backup_pending', null)
    expect(await joinExisting()).toEqual({ joined: 0, datesChanged: [] })
    expect(await getMeta('backup_pending')).toBeNull()
  })
  it('changes nothing the second time', async () => {
    await dupes()
    await joinExisting()
    await setMeta('backup_pending', null)
    expect(await joinExisting()).toEqual({ joined: 0, datesChanged: [] })
    expect(await getMeta('backup_pending')).toBeNull()
  })
})

describe('import joins same-name items (D67)', () => {
  it('leaves one Walk and one Coffee, moves the ticks and renames the money rows', async () => {
    await importFile(phoneA)
    const out = await importFile(phoneB)
    expect(out.joined).toBe(2)
    expect((await live('habits')).map((h) => h.name)).toEqual(['Walk'])
    expect((await live('categories')).map((c) => c.name)).toEqual(['Coffee'])
    expect((await live('money')).map((m) => m.category).sort()).toEqual(['Coffee', 'Coffee'])
    // the older Walk (phone A) keeps its day 5 tick, gets day 7 moved from phone B, and on day 6 phone B's later untick wins (D39)
    const ticks = (await live('habit_logs')).filter((l) => l.habit_id === 'h-a')
    expect(ticks.map((l) => [l.date, l.done]).sort()).toEqual([['2026-12-05', true], ['2026-12-06', false], ['2026-12-07', true]])
  })
  it('reports joined: 0 when nothing matches', async () => {
    expect((await importFile(phoneA)).joined).toBe(0)
  })
  it('keeps the removed habit and category as deleted rows, so nothing is lost', async () => {
    await importFile(phoneA)
    await importFile(phoneB)
    expect((await db.habits.get('h-b')).deleted_at).not.toBeNull()
    expect((await db.categories.get('c-b')).deleted_at).not.toBeNull()
  })
  it('is the same whichever file comes first', async () => {
    await importFile(phoneB)
    await importFile(phoneA)
    expect((await live('habits')).map((h) => h.id)).toEqual(['h-a'])
    expect((await live('categories')).map((c) => c.id)).toEqual(['c-a'])
  })
  it('converges across two devices and then changes nothing (no rewrite loop)', async () => {
    // device X joins, then exports; device Y receives that file, and X receives Y's export
    await importFile(phoneA)
    await importFile(phoneB)
    const fromX = await exportAll(new Date(T(26)))
    await wipe()
    await importFile(phoneB) // device Y starts with only B's data
    const afterX = await importFile(JSON.stringify(fromX))
    expect(afterX.joined).toBe(0)
    const fromY = await exportAll(new Date(T(27)))
    await wipe()
    await importFile(JSON.stringify(fromX))
    const again = await importFile(JSON.stringify(fromY))
    expect(again).toMatchObject({ added: 0, updated: 0, removed: 0, joined: 0 })
    expect((await live('habits')).map((h) => h.name)).toEqual(['Walk'])
  })
  it('sets the backup as pending when it joined something (so the folder gets the result)', async () => {
    await importFile(phoneA)
    await setMeta('backup_pending', null)
    await importFile(phoneB)
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
})
