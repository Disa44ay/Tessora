import { describe, expect, it } from 'vitest'
import { barPercents } from '../../src/lib/money-bars.js'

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
