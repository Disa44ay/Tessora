import { liveQuery } from 'dexie'
import { BUSY, BUSY_MESSAGE, underBackupLock as underLock, underBackupLockOrBusy } from '../lib/backup-lock.js'
import { localDate } from '../lib/date.js'
import { datesText, keptBothText } from '../lib/messages.js'
import { buildProblemsReport, spaceError, validateFile } from '../lib/validate.js'
import { getMeta, markBackupPending, setMeta } from '../models/meta.js'
import { db } from '../models/schema.js'
import { exportAll, SAVE_FAILED } from './export.js'
import { importFile } from './import.js'
import { readableCount, recoverFile } from './recover.js'

// Two backup files in a folder the user picked: the current one and one from an earlier day (D50). The app's database stays the working copy.
const CURRENT = 'tessora-backup.json'
const PREVIOUS = 'tessora-backup-previous.json'
const ANY_BACKUP = /^tessora-(backup(-previous)?|export[-\d]*)\.json$/
const DAMAGED_COPY = 'tessora-backup-damaged.json'
const DAMAGED_MESSAGE = {
  copy: 'The backup file is damaged, so the last daily copy was used.',
  older_kept: 'The newest backup file is damaged and cannot be restored. An earlier copy was kept.',
  no_copy: 'The backup file is damaged. It was kept as tessora-backup-damaged.json, and tessora-backup-problems.json lists what is wrong. To restore, choose an older backup with Import JSON Backup.',
}
// Answer 1 (user, 2026-12-24): wording proposed first and approved. Said when a damaged file was kept aside and the file was good again before the write.
const KEPT_DAMAGED_MESSAGE = 'Backup saved. A damaged backup file was kept as tessora-backup-damaged.json.'
const PROBLEMS = 'tessora-backup-problems.json'
// Answer 5 (user, 2026-12-24): when the app's own data fails its check, that report has its own name, so the report of a kept damaged file stays.
const APP_PROBLEMS = 'tessora-backup-app-problems.json'
// A file that cannot be used as it is: kept aside, then replaced. newer_version and not_backup are never overwritten.
const DAMAGED = ['empty', 'unreadable', 'invalid_entry']

const result = (status, message) => (message ? { status, message } : { status })
const NEEDS_PERMISSION = result('needs_permission', 'Reconnect the folder to keep saving backups.')

export async function chooseFolder() {
  if (!globalThis.showDirectoryPicker) return result('no_picker', 'This browser cannot save to a folder. Use Export.')
  let handle
  try {
    handle = await globalThis.showDirectoryPicker({ mode: 'readwrite' })
  } catch (e) {
    if (e.name === 'AbortError') return result('cancelled')
    throw e
  }
  // The picker needs the tap that opened it, so the lock is taken only now, for the writes (Q5, user 2026-12-24).
  const chosen = await underBackupLockOrBusy(async () => {
    const before = await getMeta('storage_folder')
    // A check that throws counts as a different folder, as one that rejects does.
    if (before && (await Promise.resolve().then(() => before.isSameEntry?.(handle)).catch(() => false))) {
      // D57: the same folder again changes nothing, so the earlier copy it holds is kept (user, 2026-12-24).
      await setMeta('storage_folder', handle) // the new handle carries the permission just granted
      await markBackupPending()
      return result('chosen')
    }
    await setMeta('storage_folder', handle)
    await setMeta('backup_written_at', null) // so whatever is already there is read before anything is written
    await setMeta('backup_day', null)
    await setMeta('backup_written_print', null) // the new folder's file is read, even when it equals what was last written elsewhere (D73)
    await setMeta('damaged_recoverable', null) // the offer belonged to the old folder (D72)
    await markBackupPending()
    return result('chosen')
  })
  return chosen === BUSY ? result('busy', BUSY_MESSAGE) : chosen // the folder just picked is dropped; the user taps again
}

async function readFile(folder, name) {
  try {
    return await (await folder.getFileHandle(name)).getFile()
  } catch (e) {
    if (e.name === 'NotFoundError') return null
    throw e
  }
}

// D73 (user, 2026-12-24): a file counts as changed when its content differs, told by size and SHA-256, not by its modified time.
async function printOf(text) {
  const bytes = new TextEncoder().encode(text)
  const hash = new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', bytes))
  return `${bytes.length}:${[...hash].map((b) => b.toString(16).padStart(2, '0')).join('')}`
}

async function writeFile(folder, name, text) {
  const handle = await folder.getFileHandle(name, { create: true })
  const out = await handle.createWritable() // the file is replaced only on close
  await out.write(text)
  await out.close()
  return handle
}

// Merges the newest readable Tessora file other than the current one. Returns the import result, or null when none was used.
async function mergeNewestOther(folder) {
  const files = []
  for await (const { kind, name } of folder.values()) {
    if (kind === 'file' && name !== CURRENT && ANY_BACKUP.test(name)) files.push(await readFile(folder, name))
  }
  for (const file of files.filter(Boolean).sort((a, b) => b.lastModified - a.lastModified)) {
    try {
      return await importFile(await file.text(), { lenient: true })
    } catch (e) {
      if (!DAMAGED.includes(e.reason)) throw e
    }
  }
  return null
}

// The report is for the user to read or send to the developer. The newer one replaces the older.
async function writeReport(folder, error, fileName, now, to = PROBLEMS) {
  await writeFile(folder, to, JSON.stringify(buildProblemsReport(error, fileName, now), null, 2))
}

// Reads the folder if it changed outside the app. Returns { damaged, imported, recoverable }: damaged is false, or when the current file was damaged,
// whether an earlier copy was used ('copy' or 'no_copy'); imported is the result of the import that was run, or null;
// recoverable (D72) is true when the damaged file has bad rows and at least one readable entry.
// missing is true when the app wrote the current file before and it is gone now (D69, user 2026-12-24): it is written again.
// seen is the fingerprint of the current file as read (null when there is none), so the caller can tell whether it changed again.
async function mergeOutsideChanges(folder, now) {
  const written = await getMeta('backup_written_at')
  const file = await readFile(folder, CURRENT)
  if (!file) {
    return { damaged: false, imported: written == null ? await mergeNewestOther(folder) : null, missing: written != null, seen: null }
  }
  const text = await file.text()
  const seen = await printOf(text)
  // An install from before D73 has no saved fingerprint: its own file is merged once, which changes nothing (D45).
  if (seen === (await getMeta('backup_written_print'))) return { damaged: false, imported: null, seen }
  try {
    return { damaged: false, imported: await importFile(text, { lenient: true }), seen }
  } catch (e) {
    if (!DAMAGED.includes(e.reason)) throw e
    const imported = await mergeNewestOther(folder)
    const recoverable = e.reason === 'invalid_entry' && (await readableCount(text)) > 0 // after the earlier copy is merged, so its habits count (D72)
    // Q2 (user, 2026-12-24): a newer file with nothing to restore does not replace an older kept file that can still be restored.
    if (!recoverable && (await getMeta('damaged_recoverable')) === true && (await readFile(folder, DAMAGED_COPY))) {
      return { damaged: 'older_kept', imported, recoverable: false, keepOffer: true, seen }
    }
    await writeFile(folder, DAMAGED_COPY, text)
    await writeReport(folder, e, CURRENT, now)
    return { damaged: imported ? 'copy' : 'no_copy', imported, recoverable, seen }
  }
}

async function sync(now) {
  const folder = await getMeta('storage_folder')
  if (!folder) return result('no_folder')
  let damaged, imported, recoverable, missing, keepOffer, seen
  let sawDamage = false // a damaged file was found in this sync, even if the retry then read a good one; it changes the message only
  // Every failed exit tells what the earlier merge in this sync produced: changed habit dates (D70) and a damaged file that can be restored (D72).
  const failed = () => ({ ...result('failed', [SAVE_FAILED, datesText(imported?.datesChanged)].filter(Boolean).join(' ')), ...(recoverable && { recoverable: true }) })
  try {
    if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted') return NEEDS_PERMISSION
    ;({ damaged, imported, recoverable, missing, keepOffer, seen } = await mergeOutsideChanges(folder, now))
    // D72: Settings offers "Restore Readable Entries" until the user restores. A newer damaged file replaces the kept one, so the offer follows it.
    const noteDamage = async () => {
      if (damaged && !keepOffer) await setMeta('damaged_recoverable', recoverable ? true : null)
    }
    await noteDamage()
    sawDamage = Boolean(damaged)
    const pending = await getMeta('backup_pending')
    if (!pending && !damaged && !missing) return result('nothing') // D52: a damaged current file always gets a good backup written

    // D73: the folder file is read again right before the write. When it changed meanwhile, what arrived is merged first.
    // A change that lands between this read and the write itself cannot be seen from here; the next sync merges it from the content.
    let text
    for (let attempt = 0; ; attempt++) {
      const data = await exportAll(now)
      try {
        validateFile(data)
      } catch (e) {
        if (e.name !== 'ImportError') throw e
        await writeReport(folder, e, 'app data', now, APP_PROBLEMS) // the folder file stays as it is and the backup stays pending
        return failed()
      }
      text = JSON.stringify(data)
      const latest = await readFile(folder, CURRENT)
      if ((latest ? await printOf(await latest.text()) : null) === seen) break
      if (attempt === 2) return failed() // the file keeps changing; the backup stays pending and the next sync tries again
      const again = await mergeOutsideChanges(folder, now)
      seen = again.seen
      if (again.damaged) {
        ;({ damaged, recoverable, keepOffer } = again) // the file turned damaged meanwhile: kept aside, never copied to the earlier file (D52)
        sawDamage = true
      } else damaged = false // it turned good again: it can become the earlier copy, and only the message differs; a kept damaged file and its offer stay
      if (again.imported) imported = { ...again.imported, keptBoth: (imported?.keptBoth ?? 0) + again.imported.keptBoth, datesChanged: [...(imported?.datesChanged ?? []), ...again.imported.datesChanged] }
      await noteDamage()
    }
    // Before the first write of a day, the file as it stands becomes the earlier copy. A damaged one is not kept.
    const today = localDate(now)
    const old = (await getMeta('backup_day')) !== today && !damaged && (await readFile(folder, CURRENT))
    if (old) await writeFile(folder, PREVIOUS, await old.text())
    const handle = await writeFile(folder, CURRENT, text)
    await setMeta('backup_written_at', (await handle.getFile()).lastModified)
    await setMeta('backup_written_print', await printOf(text)) // of the bytes written: a file that replaces them right after is merged at the next sync (D73)
    await setMeta('backup_day', today)
    // Answer 4 (user, 2026-12-24): the report of the app's own data failing its check is removed once a save works. A failed cleanup is not a failed save.
    await Promise.resolve().then(() => folder.removeEntry(APP_PROBLEMS)).catch(() => {})

    await db.transaction('rw', db.meta, async () => {
      if ((await getMeta('backup_pending')) === pending) await setMeta('backup_pending', null)
    })
    // D70: when the file that was read changed a habit's dates, the message says so after the usual text. D100: so does a note kept in both versions.
    const message = [DAMAGED_MESSAGE[damaged] ?? (sawDamage ? KEPT_DAMAGED_MESSAGE : 'Backup saved.'), keptBothText(imported?.keptBoth), datesText(imported?.datesChanged)].filter(Boolean).join(' ')
    return { ...result(damaged === 'no_copy' || damaged === 'older_kept' ? 'damaged' : 'saved', message), ...(recoverable && { recoverable: true }) }
  } catch (e) {
    if (e.name === 'NotAllowedError') return NEEDS_PERMISSION
    const known = spaceError(e)
    // Every exit that follows a merge tells the changed habit dates (D70) and offers the restore of a kept damaged file (D72).
    const tail = datesText(imported?.datesChanged)
    const kept = recoverable ? { recoverable: true } : {}
    if (known.reason === 'no_space') return { ...result('no_space', [known.message, tail].filter(Boolean).join(' ')), ...kept }
    if (e.name === 'ImportError') return { ...result('blocked', [e.message, tail].filter(Boolean).join(' ')), ...kept }
    return failed()
  }
}

// D72 (user, 2026-12-23): restores the readable entries of the damaged file kept in the folder, then writes a good backup.
// It holds the backup lock, so it cannot run beside a sync; inside it the sync is called directly, because a lock cannot be taken twice.
async function recover(now) {
  const folder = await getMeta('storage_folder')
  if (!folder) return result('no_folder', 'No folder is chosen.')
  try {
    if ((await folder.queryPermission({ mode: 'readwrite' })) !== 'granted') return NEEDS_PERMISSION
    const file = await readFile(folder, DAMAGED_COPY)
    if (!file) {
      await setMeta('damaged_recoverable', null)
      return result('no_damaged_file', 'There is no damaged file to restore.')
    }
    const { message } = await recoverFile(await file.text(), { kept: true })
    await setMeta('damaged_recoverable', null)
    const synced = await sync(now)
    if (synced.status === 'needs_permission') return result('needs_permission', `${message} ${NEEDS_PERMISSION.message}`)
    return result('recovered', ['failed', 'no_space', 'blocked'].includes(synced.status) ? `${message} ${synced.message}` : message)
  } catch (e) {
    if (e.name === 'NotAllowedError') return NEEDS_PERMISSION
    const known = spaceError(e)
    if (known.reason === 'no_space') return result('no_space', known.message)
    if (e.name === 'ImportError') {
      await setMeta('damaged_recoverable', null) // nothing in the kept file can be restored
      return result('rejected', e.message)
    }
    return result('failed', SAVE_FAILED)
  }
}

export const recoverFromFolder = async (now = new Date()) => {
  const out = await underBackupLockOrBusy(() => recover(now))
  return out === BUSY ? result('busy', BUSY_MESSAGE) : out
}

// Called at app start and after changes. One tab at a time.
export function syncFolder(now = new Date()) {
  return underLock(() => sync(now))
}

// Needs a tap: the browser only asks for permission in answer to one.
export async function reconnectFolder(now = new Date()) {
  const folder = await getMeta('storage_folder')
  if (!folder) return result('no_folder')
  if ((await folder.requestPermission({ mode: 'readwrite' })) !== 'granted') return NEEDS_PERMISSION
  return syncFolder(now)
}

// shortcut: any failure before the sync's own handling (such as a rejected lock request) gets the failed-save message; split the cases if they need different wording
export const syncFolderOrFailed = () => syncFolder().catch(() => result('failed', SAVE_FAILED))

// Writes 2 seconds after the last change, and at once when the app is left. Returns a stop function.
export function startAutoBackup({ delay = 2000, onResult = () => {} } = {}) {
  let timer
  const run = async () => {
    clearTimeout(timer)
    onResult(await syncFolderOrFailed())
  }
  const watch = liveQuery(() => db.meta.get('backup_pending')).subscribe((row) => {
    clearTimeout(timer)
    if (row?.value) timer = setTimeout(run, delay)
  })
  const onHide = () => {
    // Always run: the change just made may not have been announced yet. syncFolder skips the write if nothing is pending.
    if (document.visibilityState === 'hidden') run()
  }
  document.addEventListener('visibilitychange', onHide)
  return () => {
    clearTimeout(timer)
    watch.unsubscribe()
    document.removeEventListener('visibilitychange', onHide)
  }
}
