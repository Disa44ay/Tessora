import { describe, expect, it } from 'vitest'
import { GATE_DAYS, GATE_GOAL, daysUsed } from '../../src/lib/usage.js'

// ROADMAP Task 9 and PRD gate: days with at least one created row in the last 14 days, counted from created_at, all local.
const TODAY = '2026-12-14'
const at = (day, time = '12:00:00') => new Date(`${day}T${time}`).toISOString()

describe('daysUsed', () => {
  it('is 0 of 14 for an empty app', () => {
    expect(daysUsed([], TODAY)).toEqual({ used: 0, window: GATE_DAYS })
    expect(GATE_DAYS).toBe(14)
  })
  it('counts a day once however many rows were created on it', () => {
    expect(daysUsed([at('2026-12-10', '08:00:00'), at('2026-12-10', '20:00:00'), at('2026-12-10', '23:59:59')], TODAY).used).toBe(1)
  })
  it('counts today', () => {
    expect(daysUsed([at(TODAY, '00:00:01')], TODAY).used).toBe(1)
  })
  it('counts the 14th day back (13 days before today) and not the 15th', () => {
    expect(daysUsed([at('2026-12-01')], TODAY).used).toBe(1) // 13 days before 12-14
    expect(daysUsed([at('2026-11-30')], TODAY).used).toBe(0) // 14 days before
  })
  it('leaves out a row created after today', () => {
    expect(daysUsed([at('2026-12-15')], TODAY).used).toBe(0)
  })
  it('uses the local day, so a row just before midnight and one just after are two days', () => {
    expect(daysUsed([at('2026-12-10', '23:59:59'), at('2026-12-11', '00:00:01')], TODAY).used).toBe(2)
  })
  it('matches a hand count over several days', () => {
    const rows = ['2026-12-14', '2026-12-13', '2026-12-13', '2026-12-09', '2026-12-02', '2026-11-20'].map((d) => at(d))
    expect(daysUsed(rows, TODAY).used).toBe(4) // 12-14, 12-13, 12-09, 12-02; 11-20 is outside the window
  })
  it('has the goal of 12 of 14 days from the PRD gate', () => {
    expect(GATE_GOAL).toBe(12)
  })
})
