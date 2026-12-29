import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

// Found in the headed browser run (2026-12-29): a Windows display with fractional scaling gives a viewport such as 899.3 px.
// A pair "max-width: 899px" and "min-width: 900px" matches neither, so the Habits stat card showed both its dot and its 7-day strip.
// Every max-width query must therefore end just below the min-width query that takes over (a gap under 0.1 px).
const css = readFileSync('src/styles.css', 'utf8')
const maxes = [...css.matchAll(/@media \(max-width: ([0-9.]+)px\)/g)].map((m) => Number(m[1]))
const mins = [...css.matchAll(/@media \(min-width: ([0-9.]+)px\)/g)].map((m) => Number(m[1]))

describe('breakpoints leave no gap for fractional viewport widths', () => {
  it('finds the max-width queries to check', () => {
    expect(maxes.length).toBeGreaterThan(0)
  })
  for (const max of maxes) {
    it(`max-width ${max}px has no whole-pixel gap before the next min-width`, () => {
      const next = mins.filter((m) => m > max && m - max <= 1)
      for (const m of next) expect(m - max, `${max}px stops ${m - max}px short of ${m}px`).toBeLessThan(0.1)
    })
  }
})
