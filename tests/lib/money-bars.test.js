import { describe, expect, it } from 'vitest'
import { barPercents, baselineRows } from '../../src/lib/money-bars.js'

// D80: Money Snapshot bars. Each currency is scaled only against its own larger side, never across currencies (D38).
describe('barPercents', () => {
  it('scales both bars against the larger of income and expense', () => {
    expect(barPercents({ income: 200, expense: 50 })).toEqual({ income: 100, expense: 25 })
  })
  it('gives 0 and 0 when both are zero, never NaN', () => {
    expect(barPercents({ income: 0, expense: 0 })).toEqual({ income: 0, expense: 0 })
  })
  it('gives 0 for income and 100 for expense when there is only spending', () => {
    expect(barPercents({ income: 0, expense: 70 })).toEqual({ income: 0, expense: 100 })
  })
})

// User, 2026-12-30: Category Baseline lists the spending of one currency, largest first, each bar against the largest (D38: never across currencies).
describe('baselineRows', () => {
  const spent = [
    { currency: 'BDT', category: 'rent', expense: 400 },
    { currency: 'BDT', category: 'food', expense: 100 },
    { currency: 'USD', category: 'bill', expense: 9000 },
  ]
  it('keeps one currency and scales it against its own largest', () => {
    expect(baselineRows(spent, 'BDT')).toEqual([
      { category: 'rent', expense: 400, percent: 100 },
      { category: 'food', expense: 100, percent: 25 },
    ])
  })
  it('shows food, transport and bill at zero when that currency has no spending', () => {
    const zero = ['food', 'transport', 'bill'].map((category) => ({ category, expense: 0, percent: 0 }))
    expect(baselineRows([], 'BDT')).toEqual(zero)
    expect(baselineRows(spent, 'EUR')).toEqual(zero)
  })
})
