import { localDate } from '../lib/date.js'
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
    return {
      app: 'tessora',
      schema_version: CURRENT_VERSION,
      exported_at: now.toISOString(),
      settings: { country: (await getMeta('country')) ?? null, currency: (await getMeta('currency')) ?? null },
      data,
    }
  })
}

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
  URL.revokeObjectURL(link.href)
}

// Hands the file to the share sheet, or downloads it. Returns { status: 'shared' | 'downloaded' | 'cancelled', name }.
export async function saveExport(now = new Date()) {
  const name = exportFileName(now)
  const file = new File([JSON.stringify(await exportAll(now))], name, { type: 'application/json' })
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
