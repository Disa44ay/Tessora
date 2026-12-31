import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { chooseFolder, reconnectFolder, recoverFromFolder, startAutoBackup, syncFolder, syncFolderOrFailed } from '../../src/controllers/folder.js'
import { SAVE_FAILED } from '../../src/controllers/export.js'
import { importFile } from '../../src/controllers/import.js'
import { restoreSnapshot, takeSnapshot } from '../../src/controllers/snapshot.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { add, list, softDelete, update } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'
import { fakeFolder } from '../helpers/fake-folder.js'
import { datesText } from '../../src/lib/messages.js'
import { fakeLocks } from '../helpers/locks.js'

// A real folder handle can be stored in IndexedDB; the stand-in below cannot, so it is held here instead.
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

const day = (d) => new Date(2026, 11, d, 9)
const bodies = (rows) => rows.map((r) => r.body).sort()
const PREVIOUS = 'tessora-backup-previous.json'
const wipe = () => Promise.all(db.tables.map((t) => t.clear()))
let folder

async function connect() {
  vi.stubGlobal('showDirectoryPicker', async () => folder)
  await chooseFolder()
  return syncFolder(day(8))
}

// A backup file holding one note, made by this app.
async function backupWith(body) {
  await wipe()
  await add('notes', { body })
  const { exportAll } = await import('../../src/controllers/export.js')
  const text = JSON.stringify(await exportAll())
  await wipe()
  return text
}

beforeEach(async () => {
  await wipe()
  held.handle = undefined
  folder = fakeFolder()
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('chooseFolder', () => {
  it('says when the browser has no folder picker', async () => {
    expect(await chooseFolder()).toEqual({ status: 'no_picker', message: 'This browser cannot save to a folder. Use Export.' })
  })

  it('does nothing when the user closes the picker', async () => {
    vi.stubGlobal('showDirectoryPicker', async () => {
      throw new DOMException('closed', 'AbortError')
    })
    expect((await chooseFolder()).status).toBe('cancelled')
    expect(held.handle).toBeUndefined()
  })
})

describe('choosing the folder that is already chosen (D57, user 2026-12-24)', () => {
  it('keeps the earlier copy: the day\'s first write has already rotated it', async () => {
    await add('notes', { body: 'monday' })
    await connect()
    await add('notes', { body: 'wednesday 1' })
    await syncFolder(day(10))
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['monday'])
    await chooseFolder() // the same folder again
    await add('notes', { body: 'wednesday 2' })
    await syncFolder(day(10))
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['monday'])
  })
  it('still treats another folder as new: what is there is read and kept as the earlier copy', async () => {
    await connect()
    const other = fakeFolder()
    const found = await backupWith('elsewhere')
    other.put('tessora-backup.json', found)
    folder = other
    await chooseFolder()
    await syncFolder(day(10))
    expect(other.files.get(PREVIOUS).text).toBe(found)
  })
})

describe('writing', () => {
  it('writes only the current file on the first day', async () => {
    await add('notes', { body: 'a' })
    expect(await connect()).toEqual({ status: 'saved', message: 'Backup saved.' })
    expect(bodies(folder.json().data.notes)).toEqual(['a'])
    expect([...folder.files.keys()]).toEqual(['tessora-backup.json'])
    expect(await getMeta('backup_pending')).toBeNull()
  })

  it.each([
    ['add', async () => add('notes', { body: 'new' })],
    ['edit', async (n) => update('notes', n.id, { body: 'edited' })],
    ['delete', async (n) => softDelete('notes', n.id)],
    ['import', async () => importFile(await backupWithout())],
    ['restore', async () => restoreSnapshot('2026-12-07', day(8))],
  ])('marks the backup pending after %s', async (_name, change) => {
    await takeSnapshot(day(7))
    const note = await add('notes', { body: 'a' })
    await connect()
    await change(note)
    expect(await getMeta('backup_pending')).toBeTruthy()
    expect((await syncFolder(day(8))).status).toBe('saved')
    expect(folder.json().data.notes).toEqual(await db.notes.toArray())
  })

  it('does not write when nothing changed', async () => {
    await connect()
    const before = folder.files.get('tessora-backup.json').lastModified
    expect((await syncFolder(day(8))).status).toBe('nothing')
    expect(folder.files.get('tessora-backup.json').lastModified).toBe(before)
  })

  it('does nothing without a folder', async () => {
    await add('notes', { body: 'a' })
    expect((await syncFolder()).status).toBe('no_folder')
  })

  it('keeps one earlier file: everything as of the last day before today that had changes', async () => {
    await add('notes', { body: 'monday' })
    await connect()
    await add('notes', { body: 'wednesday 1' })
    await syncFolder(day(10))
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['monday'])
    await add('notes', { body: 'wednesday 2' })
    await syncFolder(day(10))
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['monday'])
    await add('notes', { body: 'friday' })
    await syncFolder(day(12))
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['monday', 'wednesday 1', 'wednesday 2'])
    expect([...folder.files.keys()].sort()).toEqual([PREVIOUS, 'tessora-backup.json'])
  })

  it('keeps a file found in the folder as the earlier one before writing over it', async () => {
    const found = await backupWith('was there')
    folder.put('tessora-backup.json', found)
    await connect()
    expect(folder.files.get(PREVIOUS).text).toBe(found)
  })

  it('leaves other files in the folder alone', async () => {
    folder.put('holiday.txt', 'x')
    await connect()
    expect(folder.files.get('holiday.txt').text).toBe('x')
  })

  it('stays pending when a change arrives while writing', async () => {
    await connect()
    await add('notes', { body: 'first' })
    const real = folder.getFileHandle
    folder.getFileHandle = async (name, options) => {
      const handle = await real(name, options)
      if (options?.create && name === 'tessora-backup.json') await add('notes', { body: 'during' })
      return handle
    }
    await syncFolder(day(8))
    expect(await getMeta('backup_pending')).toBeTruthy()
  })

  it('takes turns between tabs when the browser has locks', async () => {
    const request = vi.fn(async (_name, optionsOrRun, maybeRun) => (maybeRun ?? optionsOrRun)({}))
    vi.stubGlobal('navigator', { locks: { request } })
    await connect()
    expect(request).toHaveBeenCalledWith('tessora-backup', expect.any(Function))
  })
})

// Q5 (user, 2026-12-24): Choose Folder takes the lock only after the picker closes, so the tap that opens the picker is not kept waiting for a sync.
describe('with browser locks', () => {
  it('opens the folder picker before the lock is taken and holds it only for what follows', async () => {
    const locks = fakeLocks()
    vi.stubGlobal('navigator', { locks })
    let heldWhilePicking
    vi.stubGlobal('showDirectoryPicker', async () => {
      heldWhilePicking = locks.held('tessora-backup')
      return folder
    })
    const request = vi.spyOn(locks, 'request')
    await chooseFolder()
    expect(heldWhilePicking).toBe(false)
    expect(request).toHaveBeenCalledWith('tessora-backup', { ifAvailable: true }, expect.any(Function))
  })
  it('picks the folder while another tab is saving, then says so instead of waiting (answer 1, 2026-12-24)', async () => {
    const locks = fakeLocks()
    vi.stubGlobal('navigator', { locks })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    let release
    const other = locks.request('tessora-backup', () => new Promise((r) => (release = r))) // another tab: it did not go through this app's lock
    expect(await chooseFolder()).toEqual({ status: 'busy', message: 'Another Tessora tab is saving. Try again in a moment.' })
    expect(held.handle).toBeUndefined()
    release()
    await other
  })
  it('waits when it is this tab’s own save that holds the lock', async () => {
    vi.stubGlobal('navigator', { locks: fakeLocks({ waitLimit: 3000 }) })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    let open
    const gate = new Promise((r) => (open = r))
    const original = folder.getFileHandle
    let gated = false
    folder.getFileHandle = async (name, opts) => {
      if (!gated && name === 'tessora-backup.json' && !opts?.create) {
        gated = true
        await gate
      }
      return original(name, opts)
    }
    const saving = syncFolder(day(9))
    while (!gated) await new Promise((r) => setTimeout(r, 1)) // until the save is inside its read
    let done = false
    const choosing = chooseFolder().then((r) => ((done = true), r))
    await new Promise((r) => setTimeout(r, 30)) // long enough for a wrong 'busy' to come back
    expect(done).toBe(false)
    open()
    await saving
    expect((await choosing).status).toBe('chosen')
  })
  it('Restore Readable Entries says another tab is saving instead of waiting', async () => {
    const locks = fakeLocks()
    vi.stubGlobal('navigator', { locks })
    let release
    const other = locks.request('tessora-backup', () => new Promise((r) => (release = r)))
    await new Promise((r) => setTimeout(r, 0)) // let the other tab take its turn
    expect(await recoverFromFolder(day(9))).toEqual({ status: 'busy', message: 'Another Tessora tab is saving. Try again in a moment.' })
    release()
    await other
  })
  it('never takes the lock again inside itself: sync, restore of the damaged file and reconnect all finish', async () => {
    vi.stubGlobal('navigator', { locks: fakeLocks() })
    folder.put('tessora-backup.json', await (async () => {
      const file = JSON.parse(await backupWith('one'))
      file.data.notes.push({ ...file.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
      return JSON.stringify(file)
    })())
    await connect()
    expect((await recoverFromFolder(day(9))).status).toBe('recovered')
    folder.permission = 'prompt'
    expect((await reconnectFolder(day(9))).status).not.toBe('failed')
  })
})

// Q1 (user, 2026-12-24, D73): a changed folder file is told by its content (SHA-256 and size), not by its modified time.
describe('noticing that the folder file changed', () => {
  it('merges an outside edit even when the file reports the same modified time as our last write', async () => {
    const other = JSON.parse(await backupWith('from the other device')) // built first: it clears the app
    await add('notes', { body: 'mine' })
    await connect()
    folder.files.set('tessora-backup.json', { text: JSON.stringify(other), lastModified: folder.files.get('tessora-backup.json').lastModified })
    expect((await syncFolder(day(8))).status).toBe('saved')
    expect(bodies(await list('notes'))).toEqual(['from the other device', 'mine'])
    expect(bodies(folder.json().data.notes)).toEqual(['from the other device', 'mine'])
  })
  it('does not treat its own write as an outside change, even when the file is touched', async () => {
    await add('notes', { body: 'mine' })
    await connect()
    folder.files.get('tessora-backup.json').lastModified += 5 // a sync tool touched it, the content is the same
    expect((await syncFolder(day(8))).status).toBe('nothing')
  })
  it('merges the folder file once when the app has no saved fingerprint yet (an older install), which changes nothing', async () => {
    await add('notes', { body: 'mine' })
    await connect()
    await setMeta('backup_written_print', null)
    const out = await syncFolder(day(8))
    expect(out.status).toBe('saved')
    expect(bodies(await list('notes'))).toEqual(['mine'])
    expect((await syncFolder(day(8))).status).toBe('nothing')
  })
  it('a file that turns damaged between the first read and the write is kept aside, not copied to the earlier file (D52, D73)', async () => {
    await add('notes', { body: 'mine' })
    await connect() // day 8: writes the first file
    await add('notes', { body: 'mine too' })
    let reads = 0
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      if (name === 'tessora-backup.json' && !opts?.create && ++reads === 2) folder.put(name, '{half')
      return original(name, opts)
    }
    const out = await syncFolder(day(10)) // a new day: the file as it stands would become the earlier copy
    expect(out.status).toBe('damaged')
    expect(folder.files.get('tessora-backup-damaged.json').text).toBe('{half')
    expect(folder.files.get('tessora-backup-previous.json')?.text).not.toBe('{half')
  })

  it('reads the folder file again right before writing and merges what arrived meanwhile', async () => {
    const other = await backupWith('arrived late') // built first: it clears the app
    await add('notes', { body: 'mine' })
    await connect()
    await add('notes', { body: 'mine too' })
    let reads = 0
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      if (name === 'tessora-backup.json' && !opts?.create && ++reads === 2) folder.put(name, other) // after the merge, before the write
      return original(name, opts)
    }
    expect((await syncFolder(day(8))).status).toBe('saved')
    expect(bodies(folder.json().data.notes)).toEqual(['arrived late', 'mine', 'mine too'])
  })
})

async function backupWithout() {
  const { exportAll } = await import('../../src/controllers/export.js')
  return JSON.stringify(await exportAll())
}

describe('failures keep the backup pending and lose nothing', () => {
  it.each([
    ['lapsed permission', (f) => (f.permission = 'prompt'), 'needs_permission', 'Reconnect the folder to keep saving backups.'],
    ['a full disk', (f) => (f.fail = Object.assign(new Error('q'), { name: 'QuotaExceededError' })), 'no_space', 'The device is out of space. Free some space and try again.'],
    ['any other error', (f) => (f.fail = new Error('boom')), 'failed', 'The backup could not be saved. Your data in the app is safe.'],
  ])('%s', async (_name, breakIt, status, message) => {
    await connect()
    await add('notes', { body: 'a' })
    breakIt(folder)
    expect(await syncFolder(day(8))).toEqual({ status, message })
    expect(await getMeta('backup_pending')).toBeTruthy()
    expect(await db.notes.count()).toBe(1)
  })

  it('writes after the user reconnects', async () => {
    await connect()
    await add('notes', { body: 'a' })
    folder.permission = 'prompt'
    await syncFolder(day(8))
    expect((await reconnectFolder(day(8))).status).toBe('saved')
  })
})

describe('reading what is in the folder', () => {
  it('merges a current file that changed outside the app before writing', async () => {
    const outside = await backupWith('from outside')
    await add('notes', { body: 'mine' })
    await connect()
    folder.put('tessora-backup.json', outside)
    await syncFolder(day(8))
    expect(bodies(await list('notes'))).toEqual(['from outside', 'mine'])
    expect(bodies(folder.json().data.notes)).toEqual(['from outside', 'mine'])
  })

  it('fills an empty app from the folder (existing user)', async () => {
    folder.put('tessora-backup.json', await backupWith('old data'))
    await connect()
    expect(bodies(await list('notes'))).toEqual(['old data'])
  })

  it('writes the current file again when it was deleted and nothing else changed (D69, user 2026-12-24)', async () => {
    await add('notes', { body: 'a' })
    await connect()
    folder.files.delete('tessora-backup.json')
    const out = await syncFolder(day(8))
    expect(out).toEqual({ status: 'saved', message: 'Backup saved.' })
    expect(bodies(folder.json().data.notes)).toEqual(['a'])
    expect((await syncFolder(day(8))).status).toBe('nothing') // and then it stays quiet
  })

  it('takes a folder file with an orphan tick: the rest is merged, the tick is left out and nothing is called damaged (user 2026-12-24)', async () => {
    const file = JSON.parse(await backupWith('from the other device'))
    file.data.habit_logs.push({ id: 'o1', created_at: '2026-12-02T08:00:00.000Z', updated_at: '2026-12-02T08:00:00.000Z', deleted_at: null, habit_id: 'nobody', date: '2026-12-02', done: true })
    folder.put('tessora-backup.json', JSON.stringify(file))
    const out = await connect()
    expect(out.status).toBe('saved')
    expect(bodies(await list('notes'))).toEqual(['from the other device'])
    expect(await list('habit_logs')).toEqual([])
    expect(folder.files.has('tessora-backup-damaged.json')).toBe(false)
  })

  it('reads the newest Tessora file when there is no current file', async () => {
    folder.put(PREVIOUS, await backupWith('older'))
    folder.put('tessora-export-2026-12-02-090000.json', await backupWith('newest'))
    await connect()
    expect(bodies(await list('notes'))).toEqual(['newest'])
  })

  it('uses the earlier copy when the current file is damaged', async () => {
    folder.put(PREVIOUS, await backupWith('daily'))
    folder.put('tessora-backup.json', '{half a file')
    expect(await connect()).toEqual({ status: 'saved', message: 'The backup file is damaged, so the last daily copy was used.' })
    expect(bodies(folder.json().data.notes)).toEqual(['daily'])
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['daily']) // the damaged file is never copied
  })

  it.each([
    ['a newer app version', '{"app":"tessora","schema_version":9,"data":{}}', 'This file is from a newer version of Tessora. Update the app first.'],
    ['someone else’s file', '{"app":"other","schema_version":1,"data":{}}', 'This file is not a Tessora backup.'],
  ])('never overwrites %s', async (_name, text, message) => {
    folder.put('tessora-backup.json', text)
    await add('notes', { body: 'mine' })
    expect(await connect()).toEqual({ status: 'blocked', message })
    expect(folder.files.get('tessora-backup.json').text).toBe(text)
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
})

describe('startAutoBackup', () => {
  const until = (check) => vi.waitFor(check, { timeout: 2000, interval: 10 })

  it('writes once after a burst of changes, and at once when the app is left', async () => {
    await connect()
    const listeners = {}
    const doc = { visibilityState: 'visible', addEventListener: (t, f) => (listeners[t] = f), removeEventListener: () => {} }
    vi.stubGlobal('document', doc)
    const results = []
    const stop = startAutoBackup({ delay: 40, onResult: (r) => results.push(r.status) })
    await add('notes', { body: '1' })
    await add('notes', { body: '2' })
    await until(() => expect(results).toContain('saved'))
    expect(results.filter((s) => s === 'saved')).toHaveLength(1)
    stop()

    const stopSlow = startAutoBackup({ delay: 60000, onResult: (r) => results.push(r.status) })
    await add('notes', { body: '3' })
    doc.visibilityState = 'hidden'
    listeners.visibilitychange()
    await until(() => expect(folder.json().data.notes).toHaveLength(3))
    stopSlow()
  })

  // D42 (user, 2026-12-24): a browser that rejects the lock request still gives the user the failed-save message.
  it('shows the failed-save message when the browser rejects the lock request', async () => {
    await connect()
    vi.stubGlobal('navigator', { locks: { request: () => Promise.reject(new Error('document not fully active')) } })
    vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} })
    const results = []
    const stop = startAutoBackup({ delay: 10, onResult: (r) => results.push(r) })
    await add('notes', { body: 'x' })
    await until(() => expect(results).toEqual([expect.objectContaining({ status: 'failed', message: SAVE_FAILED })]))
    stop()
  })

  // D42 (user, 2026-12-24): the sync made when the app opens gives the same message.
  it('gives the failed-save result for the sync at app start when the browser rejects the lock request', async () => {
    await connect()
    vi.stubGlobal('navigator', { locks: { request: () => Promise.reject(new Error('document not fully active')) } })
    expect(await syncFolderOrFailed()).toMatchObject({ status: 'failed', message: SAVE_FAILED })
  })

  it('gives the sync result itself when nothing goes wrong', async () => {
    await connect()
    await add('notes', { body: 'x' })
    expect(await syncFolderOrFailed()).toMatchObject({ status: 'saved' })
  })

  it('shows the failed-save message when the app is left and the browser rejects the lock request', async () => {
    await connect()
    vi.stubGlobal('navigator', { locks: { request: () => Promise.reject(new Error('document not fully active')) } })
    const listeners = {}
    vi.stubGlobal('document', { visibilityState: 'hidden', addEventListener: (t, f) => (listeners[t] = f), removeEventListener: () => {} })
    const results = []
    const stop = startAutoBackup({ delay: 60000, onResult: (r) => results.push(r) })
    await add('notes', { body: 'x' })
    listeners.visibilitychange()
    await until(() => expect(results).toEqual([expect.objectContaining({ status: 'failed', message: SAVE_FAILED })]))
    stop()
  })
})

// D100: a folder sync that kept both versions of a note says so.
it.each([false, true])('adds the kept versions to the saved message, also when the file changes again meanwhile: %s (D100)', async (changesAgain) => {
  const late = changesAgain && (await backupWith('arrived late')) // built first: it clears the app
  const note = await add('notes', { body: 'first' })
  await new Promise((r) => setTimeout(r, 3)) // the edit gets a later time than the note
  await update('notes', note.id, { body: 'mine' })
  const { exportAll } = await import('../../src/controllers/export.js')
  const file = await exportAll()
  file.data.notes[0] = { ...file.data.notes[0], body: 'theirs', updated_at: '2999-01-01T00:00:00.000Z' }
  folder.put('tessora-backup.json', JSON.stringify(file))
  vi.stubGlobal('showDirectoryPicker', async () => folder)
  await chooseFolder()
  let reads = 0
  const original = folder.getFileHandle
  folder.getFileHandle = async (name, opts) => {
    if (changesAgain && name === 'tessora-backup.json' && !opts?.create && ++reads === 2) folder.put(name, late)
    return original(name, opts)
  }
  expect(await syncFolder()).toEqual({ status: 'saved', message: 'Backup saved. Kept both versions of 1 note edited on two devices.' })
  expect((await list('notes')).map((n) => n.body).sort()).toEqual([...(changesAgain ? ['arrived late'] : []), 'mine', 'theirs'])
})

it.each([
  ['a failed save', new Error('disk'), 'failed'],
  ['a full device', new DOMException('full', 'QuotaExceededError'), 'no_space'],
  ['a withdrawn permission', new DOMException('no', 'NotAllowedError'), 'needs_permission'],
])('still says both versions were kept after %s (D100)', async (_name, error, status) => {
  const note = await add('notes', { body: 'first' })
  await new Promise((r) => setTimeout(r, 3))
  await update('notes', note.id, { body: 'mine' })
  const { exportAll } = await import('../../src/controllers/export.js')
  const file = await exportAll()
  file.data.notes[0] = { ...file.data.notes[0], body: 'theirs', updated_at: '2999-01-01T00:00:00.000Z' }
  folder.put('tessora-backup.json', JSON.stringify(file))
  vi.stubGlobal('showDirectoryPicker', async () => folder)
  await chooseFolder()
  const original = folder.getFileHandle
  folder.getFileHandle = async (name, opts) => {
    if (opts?.create) throw error
    return original(name, opts)
  }
  const out = await syncFolder()
  expect(out.status).toBe(status)
  expect(out.message).toContain('Kept both versions of 1 note edited on two devices.')
})

// D70 (user, 2026-12-13): when the folder file changes a habit's dates, the saved message says so.
describe('dates changed by the folder file', () => {
  it('adds the new dates to the saved message', async () => {
    await add('habits', { name: 'Walk', start_date: '2026-12-10' })
    const { exportAll } = await import('../../src/controllers/export.js')
    const file = JSON.parse(JSON.stringify(await exportAll()))
    file.data.habits[0].start_date = '2026-12-05'
    file.data.habits[0].updated_at = '2999-01-01T00:00:00.000Z' // a later edit on the other device
    folder.put('tessora-backup.json', JSON.stringify(file))
    expect(await connect()).toEqual({ status: 'saved', message: 'Backup saved. Walk now starts on 2026-12-05. You can edit its start date.' })
  })
})

describe('a current file that cannot be used', () => {
  const DAMAGED_FILE = 'tessora-backup-damaged.json'
  const NO_COPY = 'The backup file is damaged. It was kept as tessora-backup-damaged.json, and tessora-backup-problems.json lists what is wrong. To restore, choose an older backup with Import JSON Backup.' // user, 2026-12-13: D52 extended, no earlier copy to use
  const REPORT = 'tessora-backup-problems.json'
  const badEntry = async (body) => {
    const file = JSON.parse(await backupWith(body))
    file.data.notes[0].body = '   ' // a blank note is refused
    return JSON.stringify(file)
  }

  // User, 2026-12-13: when there was no earlier copy to use, the message must not claim one was used.
  it('says how to restore when the current file is damaged and no earlier copy exists (D52)', async () => {
    await add('notes', { body: 'only in the app' })
    folder.put('tessora-backup.json', '{half a file')
    expect(await connect()).toEqual({ status: 'damaged', message: NO_COPY })
    expect(bodies(folder.json().data.notes)).toEqual(['only in the app'])
    expect(folder.files.get(DAMAGED_FILE).text).toBe('{half a file')
  })

  it('says how to restore when every earlier copy is damaged too (D52)', async () => {
    await add('notes', { body: 'only in the app' })
    folder.put(PREVIOUS, '{also half')
    folder.put('tessora-backup.json', '{half a file')
    expect(await connect()).toEqual({ status: 'damaged', message: NO_COPY })
  })

  // D52: a damaged current file is kept and a good backup is written, even when the app has nothing new to save.
  it('replaces a file that is damaged later, when nothing is waiting to save, and then stays quiet (D52)', async () => {
    await add('notes', { body: 'in the app' })
    await connect() // writes the first backup
    folder.put('tessora-backup.json', '{half a file') // damaged from outside; the app has nothing pending
    expect(await syncFolder(day(8))).toEqual({ status: 'damaged', message: NO_COPY })
    expect(bodies(folder.json().data.notes)).toEqual(['in the app']) // the app's data is never cleared
    expect(folder.files.get(DAMAGED_FILE).text).toBe('{half a file')
    const damagedAt = folder.files.get(DAMAGED_FILE).lastModified
    const reportAt = folder.files.get(REPORT).lastModified
    const currentAt = folder.files.get('tessora-backup.json').lastModified
    expect(await syncFolder(day(8))).toEqual({ status: 'nothing' }) // no write loop
    expect(folder.files.get(DAMAGED_FILE).lastModified).toBe(damagedAt)
    expect(folder.files.get(REPORT).lastModified).toBe(reportAt)
    expect(folder.files.get('tessora-backup.json').lastModified).toBe(currentAt)
  })

  it('keeps an unreadable file whole and writes a report with no entries', async () => {
    folder.put(PREVIOUS, await backupWith('daily'))
    folder.put('tessora-backup.json', '{half a file')
    await connect()
    expect(folder.files.get(DAMAGED_FILE).text).toBe('{half a file')
    expect(folder.json(REPORT)).toMatchObject({ app: 'tessora', kind: 'problems', file: 'tessora-backup.json', reason: 'unreadable', problem_count: 0, problems: [] })
  })

  it('treats a file with an invalid entry as damaged: keeps it, reports each problem, uses the earlier copy', async () => {
    const text = await badEntry('bad')
    folder.put(PREVIOUS, await backupWith('daily'))
    folder.put('tessora-backup.json', text)
    expect(await connect()).toEqual({ status: 'saved', message: 'The backup file is damaged, so the last daily copy was used.' })
    expect(folder.files.get(DAMAGED_FILE).text).toBe(text)
    const report = folder.json(REPORT)
    expect(report).toMatchObject({ reason: 'invalid_entry', problem_count: 1, file: 'tessora-backup.json' })
    expect(report.problems[0]).toMatchObject({ table: 'notes', field: 'body', rule: 'must not be blank', at: 'notes[0].body' })
    expect(bodies(folder.json().data.notes)).toEqual(['daily'])
    expect(bodies(folder.json(PREVIOUS).data.notes)).toEqual(['daily']) // the damaged file is never copied
  })

  it('replaces an older damaged copy with the newer one', async () => {
    folder.put(DAMAGED_FILE, 'older damage')
    folder.put('tessora-backup.json', '{newer damage')
    await connect()
    expect(folder.files.get(DAMAGED_FILE).text).toBe('{newer damage')
  })

  it('writes no damaged copy or report for a newer version or someone else’s file', async () => {
    folder.put('tessora-backup.json', '{"app":"tessora","schema_version":9,"data":{}}')
    await connect()
    expect(folder.files.has(DAMAGED_FILE)).toBe(false)
    expect(folder.files.has(REPORT)).toBe(false)
  })
})

describe('the app checks its own file before writing', () => {
  it('writes nothing, reports the problem and stays pending when its own data is invalid', async () => {
    folder.put('tessora-backup.json', await backupWith('already there'))
    await add('notes', { body: 'fine' })
    await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    const before = folder.files.get('tessora-backup.json').text
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    expect(await syncFolder(day(8))).toEqual({ status: 'failed', message: 'The backup could not be saved. Your data in the app is safe.' })
    expect(folder.files.get('tessora-backup.json').text).toBe(before)
    expect(folder.json('tessora-backup-app-problems.json')).toMatchObject({ file: 'app data', reason: 'invalid_entry' })
    expect(folder.files.has('tessora-backup-problems.json')).toBe(false)
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
})

// D72 (user, 2026-12-23): a damaged file with some good rows can be restored, only when the user asks.
describe('recovering a damaged current file', () => {
  const DAMAGED_FILE = 'tessora-backup-damaged.json'
  const COPY = 'The backup file is damaged, so the last daily copy was used.'
  const NO_COPY = 'The backup file is damaged. It was kept as tessora-backup-damaged.json, and tessora-backup-problems.json lists what is wrong. To restore, choose an older backup with Import JSON Backup.'
  const oneGoodOneBad = async () => {
    const file = JSON.parse(await backupWith('one'))
    file.data.notes.push({ ...file.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    return JSON.stringify(file)
  }

  it('offers recovery when the damaged file has good rows and no earlier copy exists', async () => {
    const text = await oneGoodOneBad()
    folder.put('tessora-backup.json', text)
    expect(await connect()).toEqual({ status: 'damaged', message: NO_COPY, recoverable: true })
    expect(await getMeta('damaged_recoverable')).toBe(true)
    expect(folder.files.get(DAMAGED_FILE).text).toBe(text)
  })

  it('offers recovery even when an earlier copy was used', async () => {
    folder.put(PREVIOUS, await backupWith('daily'))
    folder.put('tessora-backup.json', await oneGoodOneBad())
    expect(await connect()).toEqual({ status: 'saved', message: COPY, recoverable: true })
  })

  it('does not offer recovery when no row is readable or the file is not JSON', async () => {
    folder.put('tessora-backup.json', '{half a file')
    expect(await connect()).toEqual({ status: 'damaged', message: NO_COPY })
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
  })

  it('restores the good rows from the kept damaged file, saves a good backup, and clears the offer', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    const result = await recoverFromFolder(day(9))
    expect(result).toEqual({
      status: 'recovered',
      message: 'Restored 1 entry. Skipped 1 damaged entry. The damaged file was kept as tessora-backup-damaged.json.',
    })
    expect(bodies(await list('notes'))).toEqual(['one'])
    expect(bodies(folder.json().data.notes)).toEqual(['one'])
    expect(folder.files.has(DAMAGED_FILE)).toBe(true) // kept for the user to debug
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
  })

  it('says so when there is no damaged file, and clears the offer', async () => {
    await connect()
    await db.meta.put({ key: 'damaged_recoverable', value: true })
    expect(await recoverFromFolder(day(9))).toEqual({ status: 'no_damaged_file', message: 'There is no damaged file to restore.' })
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
  })

  it('asks to reconnect the folder when its permission is gone', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    folder.permission = 'prompt'
    expect((await recoverFromFolder(day(9))).status).toBe('needs_permission')
  })

  // User, 2026-12-23 (Q9): the button stays until the user restores, but only while there is something to restore.
  // User, 2026-12-24 (Q2): a newer damaged file with no readable entry does not replace an older one that can still be restored.
  it('keeps an older restorable damaged file when a newer damaged file has no readable entry', async () => {
    const older = await oneGoodOneBad()
    folder.put('tessora-backup.json', older)
    await connect()
    expect(await getMeta('damaged_recoverable')).toBe(true)
    folder.put('tessora-backup.json', '{half a file')
    const out = await syncFolder(day(10))
    expect(out).toEqual({ status: 'damaged', message: 'The newest backup file is damaged and cannot be restored. An earlier copy was kept.' })
    expect(folder.files.get('tessora-backup-damaged.json').text).toBe(older)
    expect(folder.json('tessora-backup-problems.json').reason).toBe('invalid_entry') // the report still describes the kept file
    expect(await getMeta('damaged_recoverable')).toBe(true)
    expect(JSON.parse(folder.files.get('tessora-backup.json').text).app).toBe('tessora') // the folder gets a good backup
  })
  it('still replaces the kept file when the newer one is restorable too, and clears the offer when nothing was kept to restore', async () => {
    folder.put('tessora-backup.json', '{half a file')
    await connect()
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
    folder.put('tessora-backup.json', '{other half')
    await syncFolder(day(10))
    expect(folder.files.get('tessora-backup-damaged.json').text).toBe('{other half')
  })

  it('clears the offer when the kept file cannot be restored', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    folder.put('tessora-backup-damaged.json', '{half a file')
    expect((await recoverFromFolder(day(9))).status).toBe('rejected')
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
  })
})

// Goldfish review, 2026-12-23.
describe('goldfish review findings (D72)', () => {
  const COPY_MESSAGE = 'The backup file is damaged, so the last daily copy was used.'
  const oneGoodOneBad = async () => {
    const file = JSON.parse(await backupWith('one'))
    file.data.notes.push({ ...file.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    return JSON.stringify(file)
  }
  const habitRow = (id, name, n, extra = {}) => ({ id, created_at: `2026-12-0${n}T08:00:00.000Z`, updated_at: `2026-12-0${n}T08:00:00.000Z`, deleted_at: null, name, start_date: '2026-12-01', end_date: '2026-12-31', ...extra })
  const bareFile = (data) => JSON.stringify({ app: 'tessora', schema_version: 1, exported_at: '2026-12-10T08:00:00.000Z', settings: { country: null, currency: null }, data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [], ...data } })

  it('choosing a folder clears the offer of the old one', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    expect(await getMeta('damaged_recoverable')).toBe(true)
    folder = fakeFolder()
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    expect(await getMeta('damaged_recoverable')).toBeFalsy()
  })

  it('tells the user when the backup written after a restore failed', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    folder.fail = new Error('disk')
    const result = await recoverFromFolder(day(9))
    expect(result.status).toBe('recovered')
    expect(result.message).toBe('Restored 1 entry. Skipped 1 damaged entry. The damaged file was kept as tessora-backup-damaged.json. The backup could not be saved. Your data in the app is safe.')
  })

  it('asks to reconnect when the backup after a restore finds the permission gone', async () => {
    folder.put('tessora-backup.json', await oneGoodOneBad())
    await connect()
    const original = folder.queryPermission
    let calls = 0
    folder.queryPermission = async () => (++calls > 1 ? 'prompt' : 'granted') // granted for the restore, gone for the backup that follows
    const result = await recoverFromFolder(day(9))
    folder.queryPermission = original
    expect(result.status).toBe('needs_permission')
    expect(result.message).toContain('Restored 1 entry.')
    expect(result.message).toContain('Reconnect the folder to keep saving backups.')
  })

  it('decides whether to offer recovery after the earlier copy is merged, so its habits count', async () => {
    folder.put(PREVIOUS, bareFile({ habits: [habitRow('walk-id', 'walk', 3)] }))
    // the damaged file holds only a habit with a broken date and one tick of it: readable only through the earlier copy's habit
    folder.put('tessora-backup.json', bareFile({
      habits: [habitRow('h9', 'Walk', 4, { end_date: 'nope' })],
      habit_logs: [{ id: 'l1', created_at: '2026-12-05T08:00:00.000Z', updated_at: '2026-12-05T08:00:00.000Z', deleted_at: null, habit_id: 'h9', date: '2026-12-06', done: true }],
    }))
    expect(await connect()).toEqual({ status: 'saved', message: COPY_MESSAGE, recoverable: true })
  })

  it('does not crash when a file disappears while the folder is being read', async () => {
    folder.ghosts = ['tessora-export-1.json']
    expect((await connect()).status).not.toBe('failed')
  })
})

describe('goldfish review of the backup-folder code (D73)', () => {
  it('fingerprints the bytes it wrote, so a file that replaces them right after is still merged next time', async () => {
    const other = await backupWith('arrived late') // built first: it clears the app
    await add('notes', { body: 'mine' })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      const handle = await original(name, opts)
      if (name !== 'tessora-backup.json' || !opts?.create) return handle
      return {
        ...handle,
        createWritable: async () => {
          const out = await handle.createWritable()
          return { write: out.write, close: async () => (await out.close(), folder.put(name, other)) } // another writer lands right after the write
        },
      }
    }
    expect((await syncFolder(day(8))).status).toBe('saved')
    folder.getFileHandle = original
    await syncFolder(day(9))
    expect(bodies(await list('notes'))).toEqual(['arrived late', 'mine'])
  })

  it('shows no damage message when the file turned good again before the write, and keeps the daily earlier copy', async () => {
    const good = await backupWith('from the good file')
    await add('notes', { body: 'mine' })
    await connect() // day 8
    await add('notes', { body: 'mine too' })
    folder.put('tessora-backup.json', '{half')
    let reads = 0
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      if (name === 'tessora-backup.json' && !opts?.create && ++reads === 2) folder.put(name, good)
      return original(name, opts)
    }
    const out = await syncFolder(day(10))
    expect(out).toMatchObject({ status: 'saved', message: 'Backup saved. A damaged backup file was kept as tessora-backup-damaged.json.' })
    expect(folder.files.get(PREVIOUS)?.text).toBe(good)
  })

  it('forgets the last written fingerprint when a different folder is chosen, so its file is read', async () => {
    await add('notes', { body: 'mine' })
    await connect()
    expect(await getMeta('backup_written_print')).toEqual(expect.any(String))
    const second = fakeFolder()
    vi.stubGlobal('showDirectoryPicker', async () => second)
    await chooseFolder()
    expect(await getMeta('backup_written_print')).toBeNull()
  })

  it('treats a same-folder check that throws on the spot as a different folder', async () => {
    held.handle = {
      isSameEntry: () => {
        throw new Error('stale handle')
      },
    }
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    expect((await chooseFolder()).status).toBe('chosen')
  })

  it('leaves the report of a kept damaged file alone when the app’s own data fails later (answer 5)', async () => {
    folder.put('tessora-backup.json', '{half')
    await add('notes', { body: 'fine' })
    await connect() // keeps the damaged file and writes tessora-backup-problems.json for it
    const report = folder.files.get('tessora-backup-problems.json').text
    await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    await add('notes', { body: 'again' })
    expect((await syncFolder(day(9))).status).toBe('failed')
    expect(folder.files.get('tessora-backup-problems.json').text).toBe(report)
    expect(folder.json('tessora-backup-app-problems.json')).toMatchObject({ file: 'app data' })
  })

  it('never imports the app problems file as a backup', async () => {
    folder.put('tessora-backup-app-problems.json', await backupWith('not a backup'))
    await add('notes', { body: 'mine' })
    await connect()
    expect(bodies(await list('notes'))).toEqual(['mine'])
  })

  it('keeps the restore offer when the first read was restorable and the file turned good again before the write', async () => {
    const good = await backupWith('from the good file')
    const damaged = JSON.parse(await backupWith('one'))
    damaged.data.notes.push({ ...damaged.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    await add('notes', { body: 'mine' })
    await connect() // day 8
    folder.put('tessora-backup.json', JSON.stringify(damaged))
    let reads = 0
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      if (name === 'tessora-backup.json' && !opts?.create && ++reads === 2) folder.put(name, good)
      return original(name, opts)
    }
    expect(await syncFolder(day(10))).toMatchObject({ status: 'saved', message: 'Backup saved. A damaged backup file was kept as tessora-backup-damaged.json.', recoverable: true })
    expect(await getMeta('damaged_recoverable')).toBe(true)
    expect(folder.files.has('tessora-backup-damaged.json')).toBe(true)
    expect(folder.files.get(PREVIOUS)?.text).toBe(good)
  })

  it('after giving up on a file that keeps changing, tells that habit dates changed and keeps the restore flag', async () => {
    await add('habits', { name: 'walk', start_date: '2026-01-01' })
    await add('notes', { body: 'base' })
    const base = JSON.parse(await backupWithout())
    const variant = (k) => {
      const v = JSON.parse(JSON.stringify(base))
      v.data.habits[0].start_date = '2025-12-01'
      v.data.habits[0].updated_at = '2999-01-01T00:00:00.000Z'
      v.data.notes.push({ ...v.data.notes[0], id: `n${k}`, created_at: `2026-12-0${k}T08:00:00.000Z`, body: `v${k}` })
      return JSON.stringify(v)
    }
    const damaged = JSON.parse(JSON.stringify(base))
    damaged.data.notes.push({ ...damaged.data.notes[0], id: 'bad', created_at: '2026-12-07T08:00:00.000Z', body: 7 })
    folder.put('tessora-backup.json', JSON.stringify(damaged))
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    let reads = 0
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      if (name === 'tessora-backup.json' && !opts?.create && ++reads > 1) folder.put(name, variant(reads))
      return original(name, opts)
    }
    const out = await syncFolder(day(8))
    expect(out).toMatchObject({ status: 'failed', recoverable: true })
    expect(out.message).toBe(`${SAVE_FAILED} ${datesText([{ name: 'walk', start_date: '2025-12-01' }])}`)
    expect(await getMeta('backup_pending')).toBeTruthy()
  })

  it('the failed exit when its own data is invalid still offers the restore of a damaged file that was just kept (D72)', async () => {
    const damaged = JSON.parse(await backupWith('one'))
    damaged.data.notes.push({ ...damaged.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    folder.put('tessora-backup.json', JSON.stringify(damaged))
    await add('notes', { body: 'fine' })
    await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    expect(await syncFolder(day(8))).toMatchObject({ status: 'failed', recoverable: true })
  })

  it('removes the app problems file after the next good save, and leaves the report of a kept damaged file alone (answer 4)', async () => {
    folder.put('tessora-backup.json', '{half')
    await add('notes', { body: 'fine' })
    await connect() // keeps the damaged file and its report
    const report = folder.files.get('tessora-backup-problems.json').text
    const bad = await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    await add('notes', { body: 'again' })
    expect((await syncFolder(day(9))).status).toBe('failed')
    expect(folder.files.has('tessora-backup-app-problems.json')).toBe(true)
    await db.notes.delete(bad) // the problem is fixed
    await add('notes', { body: 'fixed' })
    expect((await syncFolder(day(9))).status).toBe('saved')
    expect(folder.files.has('tessora-backup-app-problems.json')).toBe(false)
    expect(folder.files.get('tessora-backup-problems.json').text).toBe(report)
  })

  it('a good save with no app problems file to remove is still a good save', async () => {
    await add('notes', { body: 'mine' })
    expect((await connect()).status).toBe('saved')
  })

  it('a cleanup that throws on the spot after a good write is still a good save (answer 4)', async () => {
    await add('notes', { body: 'mine' })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    folder.removeEntry = () => {
      throw new Error('no such call')
    }
    expect((await syncFolder(day(8))).status).toBe('saved')
    expect(await getMeta('backup_pending')).toBeNull()
    expect((await syncFolder(day(8))).status).toBe('nothing')
  })

  it('tells the changed habit dates and offers the restore on the out-of-space and blocked exits too (D70, D72)', async () => {
    const damaged = JSON.parse(await backupWith('one'))
    damaged.data.notes.push({ ...damaged.data.notes[0], id: 'bad', created_at: '2026-12-02T08:00:00.000Z', body: 7 })
    folder.put('tessora-backup.json', JSON.stringify(damaged))
    await add('notes', { body: 'mine' })
    vi.stubGlobal('showDirectoryPicker', async () => folder)
    await chooseFolder()
    const original = folder.getFileHandle
    folder.getFileHandle = async (name, opts) => {
      const handle = await original(name, opts)
      if (name !== 'tessora-backup.json' || !opts?.create) return handle
      return { ...handle, createWritable: async () => { throw Object.assign(new Error('q'), { name: 'QuotaExceededError' }) } }
    }
    expect(await syncFolder(day(8))).toMatchObject({ status: 'no_space', recoverable: true })
  })
})
