import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { underBackupLock } from '../../src/lib/backup-lock.js'
import { fakeLocks } from '../helpers/locks.js'
import { syncFolder } from '../../src/controllers/folder.js'
import { exportBackup, reconnect, restoreFromSnapshot, startFromFile, startFromFolder } from '../../src/controllers/actions.js'
import { exportAll } from '../../src/controllers/export.js'
import { takeSnapshot } from '../../src/controllers/snapshot.js'
import { getMeta } from '../../src/models/meta.js'
import { add, list } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'
import { fakeFolder } from '../helpers/fake-folder.js'

// A folder handle cannot be stored in fake-indexeddb, so the folder key is held here (as in folder.test.js).
const held = vi.hoisted(() => ({ handle: undefined }))
vi.mock('../../src/models/meta.js', async (original) => {
  const real = await original()
  return {
    ...real,
    getMeta: async (key) => (key === 'storage_folder' ? held.handle : real.getMeta(key)),
    setMeta: async (key, value) => {
      if (key === 'storage_folder') held.handle = value
      else await real.setMeta(key, value)
    },
  }
})

const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
const bodies = (rows) => rows.map((r) => r.body).sort()
async function backupWith(body) {
  await wipe()
  await add('notes', { body })
  const text = JSON.stringify(await exportAll())
  await wipe()
  return text
}

beforeEach(async () => {
  await wipe()
  held.handle = undefined
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('startFromFile (Existing user, no folder access)', () => {
  it('imports a backup and reports the counts', async () => {
    const text = await backupWith('hello')
    expect(await startFromFile(text)).toEqual({ status: 'imported', message: 'Imported: 1 added, 0 updated, 0 removed, 0 unchanged.' })
    expect(bodies(await list('notes'))).toEqual(['hello'])
  })
  // D67 (user, 2026-12-13): the message says how many same-name items were joined; the approved text is "Joined N item(s) with the same name."
  it.each([
    [1, 'Imported: 2 added, 0 updated, 0 removed, 0 unchanged. Joined 1 item with the same name.'],
    [2, 'Imported: 3 added, 0 updated, 0 removed, 0 unchanged. Joined 2 items with the same name.'],
  ])('adds how many items it joined (%i)', async (extra, message) => {
    await wipe()
    await add('habits', { name: 'Walk', start_date: '2026-01-01', end_date: '2027-12-31' })
    for (let i = 0; i < extra; i++) await add('habits', { name: i ? 'WALK' : 'walk', start_date: '2026-01-01', end_date: '2027-12-31' })
    const text = JSON.stringify(await exportAll())
    await wipe()
    expect(await startFromFile(text)).toEqual({ status: 'imported', message })
  })
  it('says why a file was refused and changes nothing', async () => {
    expect(await startFromFile('{half')).toEqual({ status: 'rejected', message: 'This file could not be read.' })
    expect(await startFromFile('')).toEqual({ status: 'rejected', message: 'This file is empty.' })
    expect(await startFromFile('{"app":"other","schema_version":1,"data":{}}')).toMatchObject({ status: 'rejected', message: 'This file is not a Tessora backup.' })
    expect(await list('notes')).toEqual([])
  })
  it('says something went wrong on an unexpected error, and logs it for the developer', async () => {
    const text = await backupWith('x')
    const log = vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.spyOn(db, 'transaction').mockRejectedValue(new TypeError('boom'))
    expect(await startFromFile(text)).toEqual({ status: 'error', message: 'Something went wrong. Your data in the app is safe.' })
    expect(log).toHaveBeenCalled()
  })
})

// D70 (user, 2026-12-13): the import message also says when a habit's dates changed.
describe('startFromFile dates', () => {
  it('adds the new dates after the counts', async () => {
    await add('habits', { name: 'Walk', start_date: '2026-12-10' })
    const file = JSON.parse(JSON.stringify(await exportAll()))
    file.data.habits[0].start_date = '2026-12-05'
    file.data.habits[0].updated_at = '2999-01-01T00:00:00.000Z'
    expect(await startFromFile(JSON.stringify(file))).toEqual({ status: 'imported', message: 'Imported: 0 added, 1 updated, 0 removed, 0 unchanged. Walk now starts on 2026-12-05. You can edit its start date.' })
  })
})

describe('startFromFolder (Existing user on Chromium)', () => {
  it('says so when the browser has no folder picker', async () => {
    expect(await startFromFolder()).toEqual({ status: 'no_picker', message: 'This browser cannot save to a folder. Use Export.' })
  })
  it('says so when the picker is closed', async () => {
    vi.stubGlobal('showDirectoryPicker', async () => {
      throw Object.assign(new Error('x'), { name: 'AbortError' })
    })
    expect(await startFromFolder()).toEqual({ status: 'cancelled', message: 'No folder chosen.' })
  })
  it('reads the newest backup in the folder', async () => {
    const folder = fakeFolder()
    folder.put('tessora-backup.json', await backupWith('from folder'))
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    expect((await startFromFolder()).status).toBe('saved')
    expect(bodies(await list('notes'))).toEqual(['from folder'])
  })
  it('says when the folder holds no backup', async () => {
    vi.stubGlobal('showDirectoryPicker', async () => fakeFolder())
    expect(await startFromFolder()).toEqual({ status: 'empty', message: 'No backup was found there.' })
  })
  // User, 2026-12-13 (D52): a damaged file is not "no backup". The app stays empty and the message says how to restore.
  it('says the file is damaged and how to restore, not "no backup", when the only file is damaged', async () => {
    const folder = fakeFolder()
    folder.put('tessora-backup.json', '{half a file')
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    const result = await startFromFolder()
    expect(result).toEqual({ status: 'damaged', message: 'The backup file is damaged. It was kept as tessora-backup-damaged.json, and tessora-backup-problems.json lists what is wrong. To restore, choose an older backup with Import JSON Backup.' })
    expect(await db.notes.count()).toBe(0) // the app stays empty
    expect(folder.files.get('tessora-backup-damaged.json').text).toBe('{half a file')
  })
  // D72: an earlier copy that holds nothing leaves the app empty, but the damaged file's readable entries can still be offered.
  it('still offers recovery when the earlier copy used was empty', async () => {
    const folder = fakeFolder()
    folder.put('tessora-backup-previous.json', JSON.stringify(await exportAll())) // a valid backup with no entries
    const damaged = JSON.parse(await backupWith('one'))
    damaged.data.notes.push({ ...damaged.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    folder.put('tessora-backup.json', JSON.stringify(damaged))
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    const result = await startFromFolder()
    expect(result.recoverable).toBe(true)
    expect(result.status).not.toBe('empty')
  })
  it('shows the file’s own message for a file that must not be overwritten, not "no backup"', async () => {
    const folder = fakeFolder()
    folder.put('tessora-backup.json', '{"app":"tessora","schema_version":9,"data":{}}')
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    expect(await startFromFolder()).toEqual({ status: 'blocked', message: 'This file is from a newer version of Tessora. Update the app first.' })
  })
})

describe('restoreFromSnapshot', () => {
  it('restores the copy and names its day', async () => {
    await add('notes', { body: 'then' })
    await takeSnapshot(new Date(2026, 11, 8, 9))
    await add('notes', { body: 'later' })
    expect(await restoreFromSnapshot('2026-12-08')).toEqual({ status: 'restored', message: 'Restored the copy from Dec 8, 2026.' })
    expect(bodies(await list('notes'))).toEqual(['then'])
  })
  it('names the time too when the copy is the one a restore took (D97)', async () => {
    await add('notes', { body: 'current' })
    const now = new Date(2026, 11, 8, 14, 5)
    const id = `2026-12-08 ${now.toISOString()}`
    await takeSnapshot(now, id)
    const { message } = await restoreFromSnapshot(id)
    expect(message.replace(/\u202f/g, ' ')).toBe('Restored the copy from Dec 8, 2026, 2:05:00 PM.')
  })
  it('says another tab is saving instead of waiting (answer 1, 2026-12-24)', async () => {
    await takeSnapshot(new Date(2026, 11, 8, 9))
    vi.stubGlobal('navigator', { locks: { request: async (_name, _options, run) => run(null) } })
    expect(await restoreFromSnapshot('2026-12-08')).toEqual({ status: 'busy', message: 'Another Tessora tab is saving. Try again in a moment.' })
  })
  it('waits for this tab’s own save that was just asked for, and does not say busy (D74)', async () => {
    await takeSnapshot(new Date(2026, 11, 8, 9))
    vi.stubGlobal('navigator', { locks: fakeLocks() })
    const saving = syncFolder() // asked, not granted yet
    expect(await restoreFromSnapshot('2026-12-08')).toMatchObject({ status: 'restored' })
    await saving
  })
  it('says busy at once when another tab holds the lock and this tab’s own save is queued behind it (D74)', async () => {
    await add('notes', { body: 'kept' })
    await takeSnapshot(new Date(2026, 11, 8, 9))
    const locks = fakeLocks({ waitLimit: 5000 })
    vi.stubGlobal('navigator', { locks })
    let release
    const other = locks.request('tessora-backup', () => new Promise((r) => (release = r)))
    await new Promise((r) => setTimeout(r, 0))
    const saving = syncFolder() // queued behind the other tab
    const out = await Promise.race([restoreFromSnapshot('2026-12-08'), new Promise((r) => setTimeout(() => r('hung'), 1000))])
    expect(out).toMatchObject({ status: 'busy' })
    release()
    await other
    await saving
  })
  it('a second tap while another tab holds the lock is busy too, and nothing is restored after it lets go (D74)', async () => {
    await add('notes', { body: 'then' })
    await takeSnapshot(new Date(2026, 11, 8, 9))
    await add('notes', { body: 'later' })
    const locks = fakeLocks({ waitLimit: 5000 })
    vi.stubGlobal('navigator', { locks })
    let release
    const other = locks.request('tessora-backup', () => new Promise((r) => (release = r)))
    await new Promise((r) => setTimeout(r, 0))
    const taps = await Promise.all([restoreFromSnapshot('2026-12-08'), restoreFromSnapshot('2026-12-08')])
    expect(taps.map((t) => t.status)).toEqual(['busy', 'busy'])
    release()
    await other
    await new Promise((r) => setTimeout(r, 50))
    expect(bodies(await list('notes'))).toEqual(['later', 'then'])
  })
  it('after this tab’s own save ends and another tab has taken the lock, a tap is busy and does not hang (D74)', async () => {
    await takeSnapshot(new Date(2026, 11, 8, 9))
    const locks = fakeLocks({ waitLimit: 5000 })
    vi.stubGlobal('navigator', { locks })
    let openOwn
    const ownDone = new Promise((r) => (openOwn = r))
    const own = underBackupLock(() => ownDone) // this tab's save, running
    await new Promise((r) => setTimeout(r, 0))
    let release
    const other = locks.request('tessora-backup', () => new Promise((r) => (release = r))) // another tab queues behind it
    const tap = restoreFromSnapshot('2026-12-08')
    openOwn()
    await own
    const out = await Promise.race([tap, new Promise((r) => setTimeout(() => r('hung'), 1000))])
    expect(out).toMatchObject({ status: 'busy' })
    release()
    await other
  })
  it('does not mistake this tab’s own queued save for another tab when the lock moves on during the lookup (D74)', async () => {
    await add('notes', { body: 'then' })
    await takeSnapshot(new Date(2026, 11, 8, 9))
    await add('notes', { body: 'later' })
    vi.stubGlobal('navigator', { locks: fakeLocks({ waitLimit: 5000, slowQuery: true }) })
    let openA
    let openB
    const first = underBackupLock(() => new Promise((r) => (openA = r))) // this tab's save, holding
    const second = underBackupLock(() => new Promise((r) => (openB = r))) // this tab's next save, queued
    await new Promise((r) => setTimeout(r, 0))
    const tap = restoreFromSnapshot('2026-12-08')
    await new Promise((r) => setTimeout(r, 5))
    openA() // the lock passes to the queued save while the tap looks it up
    await first
    await new Promise((r) => setTimeout(r, 20))
    openB()
    await second
    expect(await tap).toMatchObject({ status: 'restored' })
    expect(bodies(await list('notes'))).toEqual(['then'])
  })
  it('says when there is no copy for that day', async () => {
    expect(await restoreFromSnapshot('2020-01-01')).toEqual({ status: 'no_snapshot', message: 'There is no copy for that day.' })
  })
})

describe('exportBackup', () => {
  it('says a downloaded file was downloaded', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('document', { createElement: () => ({ click() {} }) })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    expect(await exportBackup()).toMatchObject({ status: 'downloaded', message: 'Backup file downloaded.' })
    expect(await getMeta('last_export_at')).toBeTruthy()
  })
  it('says a shared file was shared', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: async () => {} })
    expect(await exportBackup()).toMatchObject({ status: 'shared', message: 'Backup file shared.' })
  })
  it('says something went wrong on an unexpected error', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('document', { createElement: () => { throw new Error('boom') } })
    expect(await exportBackup()).toEqual({ status: 'error', message: 'Something went wrong. Your data in the app is safe.' })
  })
  it('says when the share sheet is closed', async () => {
    vi.stubGlobal('navigator', { canShare: () => true, share: async () => { throw Object.assign(new Error('x'), { name: 'AbortError' }) } })
    expect(await exportBackup()).toMatchObject({ status: 'cancelled', message: 'Export cancelled.' })
  })
  it('passes on the failure message when its own data is invalid', async () => {
    await add('notes', { body: 'fine' })
    await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    expect(await exportBackup()).toMatchObject({ status: 'failed', message: 'The backup could not be saved. Your data in the app is safe.' })
  })
})

describe('reconnect', () => {
  it('says the folder is reconnected when there is nothing to write', async () => {
    const folder = fakeFolder()
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await startFromFolder() // connects the folder and writes once
    folder.permission = 'prompt'
    folder.requestPermission = async () => (folder.permission = 'granted')
    expect(await reconnect()).toEqual({ status: 'reconnected', message: 'Folder reconnected.' })
  })
  it('keeps asking when the user does not allow', async () => {
    const folder = fakeFolder()
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await startFromFolder()
    folder.permission = 'prompt'
    folder.requestPermission = async () => 'denied'
    expect(await reconnect()).toEqual({ status: 'needs_permission', message: 'Reconnect the folder to keep saving backups.' })
  })
  it('says what happens when there is no folder', async () => {
    expect(await reconnect()).toEqual({ status: 'no_folder' })
  })
})
