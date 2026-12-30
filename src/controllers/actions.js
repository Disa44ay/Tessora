import { copyTitle } from '../lib/date.js'
import { datesText, joinedText, keptBothText } from '../lib/messages.js'
import { db, USER_TABLES } from '../models/schema.js'
import { saveExport } from './export.js'
import { chooseFolder, reconnectFolder, recoverFromFolder as recoverFolder, syncFolder } from './folder.js'
import { importFile } from './import.js'
import { readableCount, recoverFile } from './recover.js'
import { restoreSnapshot } from './snapshot.js'

// What the backup screens call. Each returns { status, message? }; the screen shows the message (D42).
// An error with a reason is a known case with its own message. Any other error is a bug: it is logged and the user is told.
const UNEXPECTED = { status: 'error', message: 'Something went wrong. Your data in the app is safe.' }
const safely = (action) => async (...args) => {
  try {
    return await action(...args)
  } catch (e) {
    console.error(e)
    return UNEXPECTED
  }
}

export const startFromFile = safely(async (text) => {
  try {
    const { added, updated, removed, unchanged, keptBoth, joined, datesChanged } = await importFile(text)
    const note = [keptBothText(keptBoth), joinedText(joined), datesText(datesChanged)].filter(Boolean).map((t) => ` ${t}`).join('')
    return { status: 'imported', message: `Imported: ${added} added, ${updated} updated, ${removed} removed, ${unchanged} unchanged.${note}` }
  } catch (e) {
    if (!e.reason) throw e
    // D72: a file that reads but has bad rows can be recovered, if it holds at least one readable entry.
    const recoverable = e.reason === 'invalid_entry' && (await readableCount(text)) > 0
    return { status: 'rejected', message: e.message, ...(recoverable && { recoverable: true }) }
  }
})

// D72: the user chose "Restore Readable Entries". Same merge rule as an import; the result line replaces "Imported: ...".
export const recoverFromFile = safely(async (text, { kept = false } = {}) => {
  try {
    return { status: 'recovered', message: (await recoverFile(text, { kept })).message }
  } catch (e) {
    if (!e.reason) throw e
    return { status: 'rejected', message: e.message }
  }
})

export const recoverFromFolder = safely(() => recoverFolder())

async function isEmpty() {
  for (const name of USER_TABLES) if ((await db[name].count()) > 0) return false
  return true
}

// "Existing User" where the browser can pick a folder: the folder is read, merged, and becomes the backup target.
export const startFromFolder = safely(async () => {
  const picked = await chooseFolder()
  if (picked.status === 'cancelled') return { status: 'cancelled', message: 'No folder chosen.' }
  if (picked.status !== 'chosen') return picked
  const synced = await syncFolder()
  if (['blocked', 'failed', 'needs_permission', 'no_space'].includes(synced.status)) return synced
  if (synced.status !== 'damaged' && !synced.recoverable && (await isEmpty())) return { status: 'empty', message: 'No backup was found there.' } // a damaged file is not "no backup" (D52)
  return synced
})

export const restoreFromSnapshot = safely(async (id) => {
  try {
    await restoreSnapshot(id)
    return { status: 'restored', message: `Restored the copy from ${copyTitle(id)}.` }
  } catch (e) {
    if (e.reason === 'no_snapshot') return { status: 'no_snapshot', message: 'There is no copy for that day.' }
    if (e.reason === 'busy') return { status: 'busy', message: e.message }
    if (!e.reason) throw e
    return { status: 'rejected', message: e.message }
  }
})

// A tap on "Reconnect Folder". With nothing waiting to be written the folder module says nothing, so say it here.
export const reconnect = safely(async () => {
  const result = await reconnectFolder()
  return result.status === 'nothing' ? { status: 'reconnected', message: 'Folder reconnected.' } : result
})

const EXPORT_MESSAGES = { shared: 'Backup file shared.', downloaded: 'Backup file downloaded.', cancelled: 'Export cancelled.' }

export const exportBackup = safely(async () => {
  const done = await saveExport()
  return { ...done, message: done.message ?? EXPORT_MESSAGES[done.status] }
})
