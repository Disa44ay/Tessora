import { describe, expect, it } from 'vitest'
import { backupReminder, lastExportedLine } from '../../src/lib/backup-reminder.js'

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

describe('lastExportedLine', () => {
  it('says never, or the local date of the last export', () => {
    expect(lastExportedLine(undefined)).toBe('Last exported: never')
    expect(lastExportedLine(new Date(2026, 11, 8, 9).toISOString())).toBe('Last exported: 2026-12-08')
  })
})
