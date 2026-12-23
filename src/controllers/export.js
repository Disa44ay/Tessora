import { localDate } from '../lib/date.js'
import { validateFile } from '../lib/validate.js'
import { getMeta, setMeta } from '../models/meta.js'
import { CURRENT_VERSION } from '../models/migrate.js'
import { db, USER_TABLES } from '../models/schema.js'

// The whole backup file (ARCHITECTURE "Export format"). Soft-deleted rows are included so deletions merge (D39).
export async function exportAll(now = new Date()) {
  const tables = USER_TABLES.map((name) => db[name])
  // One transaction, so the file never mixes data from before and after a write.
  return db.transaction('r', [...tables, db.meta], async () => {
    const data = {}
    for (const name of USER_TABLES) data[name] = await db[name].toArray()
    // A tick whose habit is no row at all is left out (user, 2026-12-24); ticks of soft-deleted habits stay. The device keeps its rows.
    const habitIds = new Set(data.habits.map((h) => h.id))
    data.habit_logs = data.habit_logs.filter((l) => habitIds.has(l.habit_id))
    return {
      app: 'tessora',
      schema_version: CURRENT_VERSION,
      exported_at: now.toISOString(),
      settings: { country: (await getMeta('country')) ?? null, currency: (await getMeta('currency')) ?? null },
      data,
    }
  })
}

export const SAVE_FAILED = 'The backup could not be saved. Your data in the app is safe.'

// Device local time (D36, D44).
export function exportFileName(now) {
  const time = [now.getHours(), now.getMinutes(), now.getSeconds()].map((n) => String(n).padStart(2, '0')).join('')
  return `tessora-export-${localDate(now)}-${time}.json`
}

function download(file) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(file)
  link.download = file.name
  link.click()
  // The browser reads the link after the click returns, so release it later (D57).
  const url = link.href
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

// Hands the file to the share sheet, or downloads it. Returns { status: 'shared' | 'downloaded' | 'cancelled' | 'failed', name }.
// The file is checked first: a file the app itself could not import again is never handed out.
export async function saveExport(now = new Date()) {
  const name = exportFileName(now)
  const data = await exportAll(now)
  try {
    validateFile(data)
  } catch (e) {
    if (e.name !== 'ImportError') throw e
    return { status: 'failed', name, message: SAVE_FAILED }
  }
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' })
  let status
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] })
      status = 'shared'
    } catch (e) {
      if (e.name === 'AbortError') return { status: 'cancelled', name }
    }
  }
  if (!status) {
    download(file)
    status = 'downloaded'
  }
  await setMeta('last_export_at', now.toISOString())
  return { status, name }
}
