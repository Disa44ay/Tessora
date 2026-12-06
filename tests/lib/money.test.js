import { describe, expect, it } from 'vitest'
import { formatMoney, toMinor } from '../../src/lib/money.js'

describe('toMinor accepts', () => {
  it('plain amounts', () => {
    expect(toMinor('0.1', 'BDT')).toBe(10)
    expect(toMinor('100.50', 'BDT')).toBe(10050)
    expect(toMinor('1500', 'JPY')).toBe(1500)
    expect(toMinor('2200', 'USD')).toBe(220000)
  })

  it('grouped commas, including lakh grouping', () => {
    expect(toMinor('1,000', 'BDT')).toBe(100000)
    expect(toMinor('1,000.50', 'BDT')).toBe(100050)
    expect(toMinor('1,00,000', 'BDT')).toBe(10000000)
    expect(toMinor('12,34,567', 'BDT')).toBe(123456700)
  })

  it('surrounding spaces', () => {
    expect(toMinor('  100.50 ', 'BDT')).toBe(10050)
  })
})

describe('toMinor rejects', () => {
  const bad = [
    ['1,5', 'BDT'],
    ['1,50', 'BDT'],
    [',100', 'BDT'],
    ['1,0000', 'BDT'],
    ['1000,000', 'BDT'],
    ['1.000,50', 'BDT'],
    ['1.5', 'JPY'],
    ['1.0', 'JPY'],
    ['1.234', 'BDT'],
    ['৫০০', 'BDT'],
    ['0', 'BDT'],
    ['0.00', 'BDT'],
    ['-5', 'BDT'],
    ['+5', 'BDT'],
    ['', 'BDT'],
    ['abc', 'BDT'],
    ['.5', 'BDT'],
    ['100', 'XXX'],
    ['90071992547409.92', 'BDT'],
  ]
  it.each(bad)('%j in %s', (text, code) => {
    expect(() => toMinor(text, code)).toThrow()
  })
})

describe('formatMoney', () => {
  it('shows the code, a space, then the number', () => {
    expect(formatMoney(220000, 'USD')).toBe('USD 2200')
    expect(formatMoney(10050, 'BDT')).toBe('BDT 100.50')
    expect(formatMoney(220005, 'USD')).toBe('USD 2200.05')
    expect(formatMoney(500, 'JPY')).toBe('JPY 500')
    expect(formatMoney(0, 'BDT')).toBe('BDT 0')
  })

  it('never outputs a symbol, a thousands separator or a currency name', () => {
    const out = formatMoney(123456789, 'USD')
    expect(out).toBe('USD 1234567.89')
    expect(out).not.toMatch(/[$€£¥৳₹,]/)
    expect(out).not.toMatch(/dollar|taka|yen/i)
  })

  it('throws on a non-integer or an unknown code', () => {
    expect(() => formatMoney(10.5, 'USD')).toThrow()
    expect(() => formatMoney(100, 'XXX')).toThrow()
  })
})

describe('round trip', () => {
  it('formatMoney of toMinor gives back the typed amount', () => {
    expect(formatMoney(toMinor('100.50', 'BDT'), 'BDT')).toBe('BDT 100.50')
    expect(formatMoney(toMinor('1500', 'JPY'), 'JPY')).toBe('JPY 1500')
  })
})
