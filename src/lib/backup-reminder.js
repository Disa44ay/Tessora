import { localDate } from './date.js'

const DAY = 86_400_000

// The banner text, or null when no reminder is due (D36, F13).
export function backupReminder(lastExportAt, now = new Date()) {
  if (!lastExportAt) return 'No backup yet. Export now.'
  const elapsed = now - new Date(lastExportAt)
  return elapsed > 7 * DAY ? `Last export was ${Math.floor(elapsed / DAY)} days ago. Export now.` : null
}

export function lastExportedLine(lastExportAt) {
  return `Last exported: ${lastExportAt ? localDate(new Date(lastExportAt)) : 'never'}`
}
