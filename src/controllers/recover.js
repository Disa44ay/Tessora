import { splitReadable } from '../lib/recover.js'
import { datesText, joinedText, keptBothText, recoveredText } from '../lib/messages.js'
import { parseBackup, validateFile } from '../lib/validate.js'
import { migrate } from '../models/migrate.js'
import { db, USER_TABLES } from '../models/schema.js'
import { mergeFile } from './import.js'

// D72 (user, 2026-12-23): opt-in recovery of a backup that reads but has bad rows. The merge rule is the normal one (D39).
const liveCount = (file) => USER_TABLES.reduce((sum, name) => sum + file.data[name].filter((r) => r.deleted_at === null).length, 0)
const readable = async (text) => splitReadable(migrate(parseBackup(text)), await db.habits.toArray())

// How many live entries recovery could restore. 0 when the file cannot be read at all (empty, not JSON, wrong app, newer version).
export async function readableCount(text) {
  try {
    return liveCount((await readable(text)).file)
  } catch (e) {
    if (e.name === 'ImportError') return 0
    throw e
  }
}

// Restores the readable entries. kept: say that the damaged file was kept in the folder (folder paths only). Throws ImportError when the file cannot be read.
export async function recoverFile(text, { kept = false } = {}) {
  const split = await readable(text)
  validateFile(split.file) // a safety net: splitReadable's output always passes
  const merged = await mergeFile(split.file, { recover: true })
  const summary = recoveredText({
    restored: liveCount(split.file) - merged.clashedLive,
    skipped: split.skipped + merged.clashed,
    tablesSkipped: split.skippedTables.length,
    settingsIgnored: split.settingsIgnored,
    kept,
  })
  // The result line replaces "Imported: ..." and still says what D67 and D70 did.
  const note = [keptBothText(merged.keptBoth), joinedText(merged.joined), datesText(merged.datesChanged)].filter(Boolean).map((t) => ` ${t}`).join('')
  return { ...merged, message: `${summary}${note}` }
}
