import { describe, expect, it } from 'vitest'
import { MoneyError, formatMoney, parseAmount, toMinor, typedAmount } from '../../src/lib/money.js'

function reasonOf(text, code) {
  try {
    toMinor(text, code)
  } catch (e) {
    expect(e).toBeInstanceOf(MoneyError)
    return e.reason
  }
  return 'accepted'
}

describe('toMinor accepts', () => {
  it('plain amounts', () => {
    expect(toMinor('0.1', 'BDT')).toBe(10)
    expect(toMinor('100.50', 'BDT')).toBe(10050)
    expect(toMinor('1500', 'JPY')).toBe(1500)
    expect(toMinor('2200', 'USD')).toBe(220000)
    expect(toMinor('0.5', 'BDT')).toBe(50)
  })

  it('surrounding spaces', () => {
    expect(toMinor('  100.50 ', 'BDT')).toBe(10050)
  })

  it('leading zeros', () => {
    expect(toMinor('007', 'BDT')).toBe(700)
    expect(toMinor('00.5', 'BDT')).toBe(50)
  })
})

describe('toMinor rejects, each with its own reason', () => {
  const bad = [
    ['1,000', 'BDT', 'comma'],
    ['1,000.50', 'BDT', 'comma'],
    ['1,00,000', 'BDT', 'comma'],
    ['12,34,567', 'BDT', 'comma'],
    ['1,5', 'BDT', 'comma'],
    ['1,50', 'BDT', 'comma'],
    [',100', 'BDT', 'comma'],
    ['1,0000', 'BDT', 'comma'],
    ['1000,000', 'BDT', 'comma'],
    ['1.000,50', 'BDT', 'comma'],
    ['0', 'BDT', 'zero'],
    ['000', 'BDT', 'zero'],
    ['0.00', 'BDT', 'zero'],
    ['-5', 'BDT', 'sign'],
    ['+5', 'BDT', 'sign'],
    ['1.5', 'JPY', 'decimals'],
    ['1.0', 'JPY', 'decimals'],
    ['1.234', 'BDT', 'decimals'],
    ['100', 'XXX', 'currency'],
    ['abc', 'XXX', 'currency'],
    ['90071992547409.92', 'BDT', 'too_large'],
    ['', 'BDT', 'empty'],
    ['   ', 'BDT', 'empty'],
    ['abc', 'BDT', 'letters'],
    ['12a', 'BDT', 'letters'],
    ['1.2.3', 'BDT', 'letters'],
    ['1.', 'BDT', 'letters'],
    ['৫০০', 'BDT', 'non_ascii_digit'],
    ['.5', 'BDT', 'leading_dot'],
  ]
  it.each(bad)('%j in %s is %s', (text, code, reason) => {
    expect(reasonOf(text, code)).toBe(reason)
  })

  it('gives the approved message text', () => {
    const msg = (text, code) => {
      try {
        toMinor(text, code)
      } catch (e) {
        return e.message
      }
    }
    expect(msg('1,000', 'BDT')).toBe('Type digits only, with no commas.')
    expect(msg('0', 'BDT')).toBe('The amount must be more than zero.')
    expect(msg('-5', 'BDT')).toBe('Type digits only, with no minus or plus sign.')
    expect(msg('1.234', 'BDT')).toBe('BDT allows 2 decimal places.')
    expect(msg('1.5', 'JPY')).toBe('JPY allows 0 decimal places.')
    expect(msg('1', 'XXX')).toBe('This currency is not supported.')
    expect(msg('90071992547409.92', 'BDT')).toBe('This amount is too large.')
    expect(msg('', 'BDT')).toBe('Type an amount.')
    expect(msg('abc', 'BDT')).toBe('Type digits only.')
    expect(msg('৫০০', 'BDT')).toBe('Type digits 0 to 9 only.')
    expect(msg('.5', 'BDT')).toBe('Start with a digit, for example 0.5.')
  })
})

describe('parseAmount notes (accepted but changed)', () => {
  it('says nothing for a clean amount', () => {
    expect(parseAmount('100.50', 'BDT')).toEqual({ minor: 10050, notes: [] })
    expect(parseAmount('0.5', 'BDT').notes).toEqual([])
    expect(parseAmount('0.05', 'BDT').notes).toEqual([])
  })

  it('notes stripped leading zeros', () => {
    expect(parseAmount('007', 'BDT')).toEqual({
      minor: 700,
      notes: [{ reason: 'leading_zeros', message: 'Read as 7.' }],
    })
    expect(parseAmount('00.5', 'BDT').notes).toEqual([{ reason: 'leading_zeros', message: 'Read as 0.5.' }])
  })

  it('notes trimmed spaces', () => {
    expect(parseAmount(' 100 ', 'BDT')).toEqual({
      minor: 10000,
      notes: [{ reason: 'spaces_trimmed', message: 'Spaces removed.' }],
    })
  })

  it('gives both notes when both apply', () => {
    expect(parseAmount(' 007 ', 'BDT').notes.map((n) => n.reason)).toEqual(['spaces_trimmed', 'leading_zeros'])
  })
})

describe('formatMoney', () => {
  it('shows the code, a space, then the number', () => {
    expect(formatMoney(220000, 'USD')).toBe('USD 2,200')
    expect(formatMoney(10050, 'BDT')).toBe('BDT 100.50')
    expect(formatMoney(220005, 'USD')).toBe('USD 2,200.05')
    expect(formatMoney(500, 'JPY')).toBe('JPY 500')
    expect(formatMoney(0, 'BDT')).toBe('BDT 0')
  })

  it('groups BDT, INR and PKR in lakh style', () => {
    expect(formatMoney(99900, 'BDT')).toBe('BDT 999')
    expect(formatMoney(100000, 'BDT')).toBe('BDT 1,000')
    expect(formatMoney(9999900, 'BDT')).toBe('BDT 99,999')
    expect(formatMoney(10000000, 'BDT')).toBe('BDT 1,00,000')
    expect(formatMoney(100000000, 'BDT')).toBe('BDT 10,00,000')
    expect(formatMoney(10000050, 'BDT')).toBe('BDT 1,00,000.50')
    expect(formatMoney(10000000, 'INR')).toBe('INR 1,00,000')
    expect(formatMoney(10000000, 'PKR')).toBe('PKR 1,00,000')
  })

  it('groups every other code in Western style', () => {
    expect(formatMoney(99900, 'USD')).toBe('USD 999')
    expect(formatMoney(100000, 'USD')).toBe('USD 1,000')
    expect(formatMoney(123456789, 'USD')).toBe('USD 1,234,567.89')
    expect(formatMoney(10000000, 'EUR')).toBe('EUR 100,000')
    expect(formatMoney(1500, 'JPY')).toBe('JPY 1,500')
  })

  it('never outputs a symbol or a currency name', () => {
    const out = formatMoney(123456789, 'USD')
    expect(out).not.toMatch(/[$€£¥৳₹]/)
    expect(out).not.toMatch(/dollar|taka|yen/i)
  })

  // D43: a negative computed amount shows as code, a minus sign, then the number.
  it('shows a negative amount as code, minus, then the number', () => {
    expect(formatMoney(-50000, 'BDT')).toBe('BDT -500')
    expect(formatMoney(-10050, 'BDT')).toBe('BDT -100.50')
    expect(formatMoney(-12345678, 'BDT')).toBe('BDT -1,23,456.78')
    expect(formatMoney(-150000, 'USD')).toBe('USD -1,500')
    expect(formatMoney(-500, 'JPY')).toBe('JPY -500')
    expect(formatMoney(-1, 'USD')).toBe('USD -0.01')
  })

  it('throws on a non-integer or an unknown code', () => {
    expect(() => formatMoney(10.5, 'USD')).toThrow()
    expect(formatMoney(18014398509481982, 'BDT')).toBe('BDT 18,01,43,98,50,94,819.82') // a total of two huge entries still shows
    expect(() => formatMoney(NaN, 'USD')).toThrow()
    expect(() => formatMoney(100, 'XXX')).toThrow()
  })
})

describe('round trip', () => {
  it('formatMoney of toMinor gives back the typed amount, grouped', () => {
    expect(formatMoney(toMinor('100.50', 'BDT'), 'BDT')).toBe('BDT 100.50')
    expect(formatMoney(toMinor('1500', 'JPY'), 'JPY')).toBe('JPY 1,500')
    expect(formatMoney(toMinor('100000', 'BDT'), 'BDT')).toBe('BDT 1,00,000')
  })
})

describe('typedAmount', () => {
  it('gives back digits that parseAmount reads as the same amount', () => {
    for (const [minor, code] of [[10050, 'BDT'], [100, 'USD'], [5, 'USD'], [500, 'JPY'], [12345678, 'BDT']]) {
      expect(toMinor(typedAmount(minor, code), code)).toBe(minor)
    }
    expect(typedAmount(10050, 'BDT')).toBe('100.50')
    expect(typedAmount(500, 'JPY')).toBe('500')
    expect(typedAmount(5, 'USD')).toBe('0.05')
  })
})
