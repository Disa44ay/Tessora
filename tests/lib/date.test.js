import { describe, expect, it } from 'vitest'
import { localDate } from '../../src/lib/date.js'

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
