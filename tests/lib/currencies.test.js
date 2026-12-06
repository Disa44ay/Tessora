import { describe, expect, it } from 'vitest'
import { CURRENCIES, currencyFor, minorDigits } from '../../src/lib/currencies.js'

describe('CURRENCIES', () => {
  it('lists the 12 starter countries from ARCHITECTURE.md', () => {
    expect(CURRENCIES.map((c) => [c.country, c.code, c.minor])).toEqual([
      ['Bangladesh', 'BDT', 2],
      ['India', 'INR', 2],
      ['Pakistan', 'PKR', 2],
      ['United States', 'USD', 2],
      ['Canada', 'CAD', 2],
      ['Australia', 'AUD', 2],
      ['United Kingdom', 'GBP', 2],
      ['Euro area', 'EUR', 2],
      ['United Arab Emirates', 'AED', 2],
      ['Saudi Arabia', 'SAR', 2],
      ['Malaysia', 'MYR', 2],
      ['Japan', 'JPY', 0],
    ])
  })

  it('has unique codes and unique countries', () => {
    expect(new Set(CURRENCIES.map((c) => c.code)).size).toBe(CURRENCIES.length)
    expect(new Set(CURRENCIES.map((c) => c.country)).size).toBe(CURRENCIES.length)
  })
})

describe('currencyFor', () => {
  it('returns the currency code for a country', () => {
    expect(currencyFor('Bangladesh')).toBe('BDT')
    expect(currencyFor('Japan')).toBe('JPY')
  })

  it('returns undefined for an unknown country', () => {
    expect(currencyFor('Atlantis')).toBeUndefined()
  })
})

describe('minorDigits', () => {
  it('returns the minor-unit digits for a code', () => {
    expect(minorDigits('BDT')).toBe(2)
    expect(minorDigits('JPY')).toBe(0)
  })

  it('returns undefined for a code not in the list', () => {
    expect(minorDigits('XXX')).toBeUndefined()
  })
})
