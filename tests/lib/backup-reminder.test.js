import { describe, expect, it } from 'vitest'
import { backupReminder, exportedPill } from '../../src/lib/backup-reminder.js'

const NOW = new Date('2026-12-10T12:00:00.000Z')
const DAY = 86_400_000
const ago = (ms) => new Date(NOW.getTime() - ms).toISOString()

// D36, F13: a banner when there has been no export, or the last one is more than 7 days old.
describe('backupReminder', () => {
  it('asks for a first backup when there has never been an export', () => {
    expect(backupReminder(undefined, NOW)).toBe('No backup yet. Export now.')
    expect(backupReminder(null, NOW)).toBe('No backup yet. Export now.')
  })
  it('stays quiet up to and including 7 days', () => {
    expect(backupReminder(ago(0), NOW)).toBeNull()
    expect(backupReminder(ago(7 * DAY), NOW)).toBeNull()
  })
  it('names the age once it is more than 7 days', () => {
    expect(backupReminder(ago(7 * DAY + 1), NOW)).toBe('Last export was 7 days ago. Export now.')
    expect(backupReminder(ago(9 * DAY), NOW)).toBe('Last export was 9 days ago. Export now.')
  })
})

// User, 2026-12-26 (design reference): the header pill says "Exported: Dec 14" or "Not exported yet".
describe('exportedPill', () => {
  it('says not exported yet, or the local day of the last export as month and day', () => {
    expect(exportedPill(undefined)).toBe('Not exported yet')
    expect(exportedPill(null)).toBe('Not exported yet')
    expect(exportedPill(new Date(2026, 11, 8, 9).toISOString())).toBe('Exported: Dec 8')
    expect(exportedPill(new Date(2026, 11, 14, 23, 30).toISOString())).toBe('Exported: Dec 14')
  })
})
