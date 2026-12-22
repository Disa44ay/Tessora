import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { recoverFromFile, startFromFile } from '../../src/controllers/actions.js'
import { listSnapshots } from '../../src/controllers/snapshot.js'
import { list } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'

// D72 (user, 2026-12-23): opt-in recovery of a backup that reads but has bad rows. Merge rule is the normal one (D39).
const T = (day) => `2026-12-${String(day).padStart(2, '0')}T08:00:00.000Z`
const note = (n, extra = {}) => ({ id: `id-${n}`, created_at: T(n), updated_at: T(n), deleted_at: null, body: `note ${n}`, ...extra })
const fileOf = (notes, data = {}) =>
  JSON.stringify({
    app: 'tessora',
    schema_version: 1,
    exported_at: T(20),
    settings: { country: null, currency: null },
    data: { tasks: [], notes, money: [], categories: [], habits: [], habit_logs: [], ...data },
  })
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const bodies = async () => (await list('notes')).map((n) => n.body).sort()

beforeEach(wipe)

describe('startFromFile on a file with a bad row', () => {
  it('refuses it as before and offers recovery', async () => {
    const result = await startFromFile(fileOf([note(1), note(2, { body: 7 })]))
    expect(result).toEqual({ status: 'rejected', message: 'This file has an invalid entry, so nothing was imported.', recoverable: true })
    expect(await bodies()).toEqual([])
  })

  it('does not offer recovery when no entry is readable (user, 2026-12-23)', async () => {
    const result = await startFromFile(fileOf([note(2, { body: 7 })]))
    expect(result.status).toBe('rejected')
    expect(result.recoverable).toBeUndefined()
  })

  it('does not offer recovery for a file that cannot be read at all (user, 2026-12-23)', async () => {
    const result = await startFromFile('{half a file')
    expect(result).toEqual({ status: 'rejected', message: 'This file could not be read.' })
  })

  it('does not offer recovery for a file from a newer version', async () => {
    const result = await startFromFile(JSON.stringify({ app: 'tessora', schema_version: 99, data: {} }))
    expect(result.recoverable).toBeUndefined()
  })
})

describe('recoverFromFile', () => {
  it('restores the good rows and says what was skipped', async () => {
    const result = await recoverFromFile(fileOf([note(1), note(2, { body: 7 }), note(3)]))
    expect(result).toEqual({ status: 'recovered', message: 'Restored 2 entries. Skipped 1 damaged entry.' })
    expect(await bodies()).toEqual(['note 1', 'note 3'])
  })

  it('takes a copy first so Restore can undo it', async () => {
    await recoverFromFile(fileOf([note(1), note(2, { body: 7 })]))
    expect((await listSnapshots()).length).toBeGreaterThan(0)
  })

  it('merges with the data already on the device by the normal rule (D39)', async () => {
    await db.notes.add(note(1, { updated_at: T(15), body: 'newer here' }))
    await recoverFromFile(fileOf([note(1), note(3), note(4, { body: 7 })]))
    expect(await bodies()).toEqual(['newer here', 'note 3'])
  })

  it('keeps a good row of a bad table next to the bad ones', async () => {
    const result = await recoverFromFile(fileOf([], { tasks: [{ id: 't', created_at: T(1), updated_at: T(1), deleted_at: null, title: 'x', due: 'nope', done: false }] }))
    expect(result.message).toBe('Restored 0 entries. Skipped 1 damaged entry.')
  })

  it('counts only live entries as restored', async () => {
    const result = await recoverFromFile(fileOf([note(1), note(2, { deleted_at: T(5), updated_at: T(5) }), note(3, { body: 7 })]))
    expect(result.message).toBe('Restored 1 entry. Skipped 1 damaged entry.')
  })

  it('says when settings were ignored and when a whole list was skipped', async () => {
    const text = JSON.stringify({ ...JSON.parse(fileOf([note(1)])), settings: { currency: 'ZZZ' } })
    expect((await recoverFromFile(text)).message).toBe('Restored 1 entry. Some settings in the file were ignored.')
    const listless = JSON.parse(fileOf([note(2)]))
    listless.data.money = { oops: true }
    expect((await recoverFromFile(JSON.stringify(listless))).message).toBe(
      'Restored 1 entry. A whole list could not be read and was skipped.',
    )
  })

  it('skips a row whose id belongs to a different local entry and counts it (choice 4, D53 stays for normal import)', async () => {
    await db.notes.add(note(1, { id: 'shared', created_at: T(1) }))
    const text = fileOf([note(2, { id: 'shared', created_at: T(2) }), note(3)])
    expect((await startFromFile(text)).status).toBe('rejected') // normal import still refuses the whole file
    expect(await bodies()).toEqual(['note 1'])
    const result = await recoverFromFile(text)
    expect(result.message).toBe('Restored 1 entry. Skipped 1 damaged entry.')
    expect(await bodies()).toEqual(['note 1', 'note 3'])
  })

  it('offers recovery for a file whose only problem is an id clash', async () => {
    await db.notes.add(note(1, { id: 'shared', created_at: T(1) }))
    const result = await startFromFile(fileOf([note(2, { id: 'shared', created_at: T(2) }), note(3)]))
    expect(result.recoverable).toBe(true)
  })

  it('adds the joined and dates text like an import does (D67, D70)', async () => {
    const habit = (n, extra) => ({ id: `h${n}`, created_at: T(n), updated_at: T(n), deleted_at: null, name: 'Walk', start_date: '2026-12-01', end_date: '2026-12-10', ...extra })
    await db.habits.add(habit(1))
    const text = fileOf([note(9, { body: 7 })], { habits: [habit(2, { end_date: '2026-12-20' })] })
    const { message } = await recoverFromFile(text)
    expect(message).toContain('Joined 1 item with the same name.')
    expect(message).toContain('Walk now runs 2026-12-01 to 2026-12-20.')
  })

  it('still refuses a file that cannot be read, with its own message', async () => {
    expect(await recoverFromFile('{half a file')).toEqual({ status: 'rejected', message: 'This file could not be read.' })
  })

  it('moves ticks of a skipped habit to the device habit of the same name (choice 6, D67)', async () => {
    const dev = { id: 'dev', created_at: T(1), updated_at: T(1), deleted_at: null, name: 'walk', start_date: '2026-12-01', end_date: '2026-12-31' }
    await db.habits.add(dev)
    const lost = { ...dev, id: 'lost', created_at: T(2), updated_at: T(2), name: ' Walk ', start_date: 'nope' }
    const tick = { id: 'tk', created_at: T(3), updated_at: T(3), deleted_at: null, habit_id: 'lost', date: '2026-12-05', done: true }
    const result = await recoverFromFile(fileOf([], { habits: [lost], habit_logs: [tick] }))
    expect(result.message).toBe('Restored 1 entry. Skipped 1 damaged entry.')
    expect((await list('habit_logs')).map((l) => l.habit_id)).toEqual(['dev'])
  })
})

// Goldfish review, 2026-12-23: an id that belongs to a different habit on the device must not take the file's ticks.
describe('recoverFromFile, a habit whose id is another habit on the device', () => {
  const habit = (id, name, n, extra = {}) => ({ id, created_at: T(n), updated_at: T(n), deleted_at: null, name, start_date: '2026-12-01', end_date: '2026-12-31', ...extra })
  const tick = { id: 'tk', created_at: T(8), updated_at: T(8), deleted_at: null, habit_id: 'h1', date: '2026-12-05', done: true }
  it('does not put the tick on the device habit that owns the id', async () => {
    await db.habits.add(habit('h1', 'Swim', 5))
    const result = await recoverFromFile(fileOf([note(9, { body: 7 })], { habits: [habit('h1', 'Run', 1)], habit_logs: [tick] }))
    expect(await db.habit_logs.count()).toBe(0)
    expect(result.message).toBe('Restored 0 entries. Skipped 3 damaged entries.')
  })
  it('moves the tick to the device habit with the same name instead', async () => {
    await db.habits.bulkAdd([habit('h1', 'Swim', 5), habit('r', 'run', 2)])
    await recoverFromFile(fileOf([note(9, { body: 7 })], { habits: [habit('h1', 'Run', 1)], habit_logs: [tick] }))
    expect((await db.habit_logs.toArray()).map((l) => l.habit_id)).toEqual(['r'])
  })
})
