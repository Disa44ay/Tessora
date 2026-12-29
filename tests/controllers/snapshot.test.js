import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { listSnapshots, restoreSnapshot, snapshotOnOpen, takeSnapshot } from '../../src/controllers/snapshot.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { add, list, update } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'

const bodies = (rows) => rows.map((r) => r.body).sort()
const day = (d, h = 9) => new Date(2026, 11, d, h)

afterEach(() => vi.unstubAllGlobals())
beforeEach(async () => {
  vi.restoreAllMocks()
  await Promise.all(db.tables.map((t) => t.clear()))
})

describe('snapshotOnOpen', () => {
  it('takes one on the first open of a day and leaves it on later opens', async () => {
    await snapshotOnOpen(day(8))
    await add('notes', { body: 'later' })
    await snapshotOnOpen(day(8, 18))
    const [snap] = await db.snapshots.toArray()
    expect(snap.data.data.notes).toEqual([])
    await snapshotOnOpen(day(9))
    expect(await db.snapshots.count()).toBe(2)
  })
})

describe('listSnapshots', () => {
  it('lists newest first without the data', async () => {
    await takeSnapshot(day(7))
    await takeSnapshot(day(8))
    expect(await listSnapshots()).toEqual([
      { id: '2026-12-08', taken_at: day(8).toISOString() },
      { id: '2026-12-07', taken_at: day(7).toISOString() },
    ])
  })
})

describe('restoreSnapshot', () => {
  // Q5 (user, 2026-12-24): a restore does not run beside a folder sync.
  it('takes the backup lock while it replaces the data', async () => {
    const note = await add('notes', { body: 'before' })
    await takeSnapshot(day(7))
    const request = vi.fn(async (_name, _options, run) => run({}))
    vi.stubGlobal('navigator', { locks: { request } })
    await restoreSnapshot('2026-12-07', day(8))
    vi.unstubAllGlobals()
    expect(request).toHaveBeenCalledWith('tessora-backup', { ifAvailable: true }, expect.any(Function))
    expect(await list('notes')).toEqual([note])
  })

  it('replaces the data: later entries go and edits are undone', async () => {
    const note = await add('notes', { body: 'before' })
    await takeSnapshot(day(7))
    await update('notes', note.id, { body: 'after' })
    await add('notes', { body: 'added later' })
    await add('habits', { name: 'gym', start_date: '2026-01-01', end_date: '2027-12-31' })
    await restoreSnapshot('2026-12-07', day(8))
    expect(await list('notes')).toEqual([note])
    expect(await db.habits.count()).toBe(0)
  })

  it('first keeps a copy of the current data as today’s snapshot', async () => {
    await takeSnapshot(day(7))
    await add('notes', { body: 'current' })
    await restoreSnapshot('2026-12-07', day(8))
    const today = await db.snapshots.get('2026-12-08')
    expect(today.data.data.notes.map((n) => n.body)).toEqual(['current'])
  })

  it('can restore today’s own snapshot', async () => {
    await add('notes', { body: 'morning' })
    await takeSnapshot(day(8))
    await add('notes', { body: 'noon' })
    await restoreSnapshot('2026-12-08', day(8, 18))
    expect((await list('notes')).map((n) => n.body)).toEqual(['morning'])
  })

  it('brings back country and currency but keeps other device settings', async () => {
    await setMeta('country', 'Japan')
    await setMeta('currency', 'JPY')
    await takeSnapshot(day(7))
    await setMeta('country', 'Bangladesh')
    await setMeta('currency', 'BDT')
    await setMeta('last_export_at', 'x')
    await restoreSnapshot('2026-12-07', day(8))
    expect([await getMeta('country'), await getMeta('currency'), await getMeta('last_export_at')]).toEqual(['Japan', 'JPY', 'x'])
  })

  it('refuses a snapshot that is not there and changes nothing', async () => {
    await add('notes', { body: 'kept' })
    await expect(restoreSnapshot('2020-01-01', day(8))).rejects.toMatchObject({ reason: 'no_snapshot' })
    expect(await db.notes.count()).toBe(1)
    expect(await db.snapshots.count()).toBe(0)
  })

  it('changes nothing when a write fails midway', async () => {
    await takeSnapshot(day(7))
    await add('notes', { body: 'kept' })
    vi.spyOn(db.habits, 'bulkAdd').mockRejectedValue(new Error('disk'))
    await expect(restoreSnapshot('2026-12-07', day(8))).rejects.toThrow('disk')
    expect(await db.notes.count()).toBe(1)
  })

  it('says when the device is out of space', async () => {
    await takeSnapshot(day(7))
    const full = new Error('quota')
    full.name = 'QuotaExceededError'
    vi.spyOn(db.snapshots, 'put').mockRejectedValue(full)
    await expect(restoreSnapshot('2026-12-07', day(8))).rejects.toThrow('The device is out of space. Free some space and try again.')
  })
})

describe('restoreSnapshot goldfish review (Q5)', () => {
  it('restores the snapshot as it stands once the lock is granted, not as it stood before the wait', async () => {
    await add('notes', { body: 'old' })
    await takeSnapshot(day(7))
    await db.notes.clear()
    await add('notes', { body: 'newer' })
    await takeSnapshot(day(6))
    const newer = (await db.snapshots.get('2026-12-06')).data
    const request = async (_name, _options, run) => {
      const snap = await db.snapshots.get('2026-12-07') // a sync replaces this snapshot while the restore waits
      await db.snapshots.put({ ...snap, data: newer })
      return run({})
    }
    vi.stubGlobal('navigator', { locks: { request } })
    await restoreSnapshot('2026-12-07', day(8))
    vi.unstubAllGlobals()
    expect((await list('notes')).map((n) => n.body)).toEqual(['newer'])
  })
  it('says another tab is saving instead of waiting (answer 1)', async () => {
    await add('notes', { body: 'kept' })
    await takeSnapshot(day(7))
    await add('notes', { body: 'later' })
    const request = async (_name, _options, run) => run(null)
    vi.stubGlobal('navigator', { locks: { request } })
    await expect(restoreSnapshot('2026-12-07', day(8))).rejects.toMatchObject({ reason: 'busy', message: 'Another Tessora tab is saving. Try again in a moment.' })
    expect(await db.snapshots.count()).toBe(1) // no safety copy was taken
    expect(bodies(await list('notes'))).toEqual(['kept', 'later'])
  })
})
