import { describe, expect, it } from 'vitest'
import { nameKey } from '../../src/lib/names.js'

// D67 (user, 2026-12-13): names are compared ignoring capitals and spaces at the ends.
describe('nameKey', () => {
  it('ignores capitals and spaces at the ends', () => {
    expect(nameKey('Gym')).toBe(nameKey('gym'))
    expect(nameKey('GYm')).toBe(nameKey(' Gym '))
  })
  // D67 (user, 2026-12-24): German double s and the Greek final sigma count as the same letters.
  it('treats ß, ẞ and ss as the same', () => {
    expect(nameKey('Straße')).toBe(nameKey('STRASSE'))
    expect(nameKey('STRAẞE')).toBe(nameKey('strasse'))
  })
  it('treats the Greek final sigma ς and σ as the same', () => {
    expect(nameKey('ΟΔΟΣ')).toBe(nameKey('οδοσ'))
    expect(nameKey('οδος')).toBe(nameKey('οδοσ'))
  })
  it('does not fold anything else', () => {
    expect(nameKey('café')).not.toBe(nameKey('cafe'))
    expect(nameKey('ı')).not.toBe(nameKey('i'))
  })
  it('keeps spaces and characters inside the name', () => {
    expect(nameKey('Gym2')).not.toBe(nameKey('Gym'))
    expect(nameKey('Gy m')).not.toBe(nameKey('Gym'))
  })
})
