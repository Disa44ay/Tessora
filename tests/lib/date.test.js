import { describe, expect, it } from 'vitest'
import { dayTitle, fullDate, localDate, monthTitle } from '../../src/lib/date.js'

process.env.TZ = 'Asia/Dhaka'

describe('localDate', () => {
  it('runs in Dhaka time (UTC+6), or the tests below prove nothing', () => {
    expect(new Date('2026-12-06T19:30:00Z').getHours()).toBe(1)
  })

  it('uses the local day, not the UTC day', () => {
    // 01:00 on 7 Dec in Dhaka is still 6 Dec in UTC.
    expect(localDate(new Date('2026-12-06T19:30:00Z'))).toBe('2026-12-07')
  })

  it('rolls over the year in local time', () => {
    expect(localDate(new Date('2026-12-31T18:30:00Z'))).toBe('2027-01-01')
  })

  it('pads single-digit months and days', () => {
    expect(localDate(new Date('2026-03-05T06:00:00Z'))).toBe('2026-03-05')
  })
})

// Mockup 03, user's answers of 2026-12-30: fixed English wording, whatever the browser language.
describe('Habits screen titles', () => {
  it('names the month and the year', () => {
    expect(monthTitle(2026, 12)).toBe('December 2026')
    expect(monthTitle(2027, 1)).toBe('January 2027')
  })
  it('names a day in short form', () => {
    expect(dayTitle('2026-12-14')).toBe('Mon, Dec 14')
  })
})

describe('fullDate', () => {
  it('reads as a short month, day and year', () => {
    expect(fullDate(new Date('2026-12-14T12:00:00'))).toBe('Dec 14, 2026')
    expect(fullDate(new Date('2027-01-02T12:00:00'))).toBe('Jan 2, 2027')
  })
})
