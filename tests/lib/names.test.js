import { describe, expect, it } from 'vitest'
import { nameKey } from '../../src/lib/names.js'

// D67 (user, 2026-12-13): names are compared ignoring capitals and spaces at the ends.
describe('nameKey', () => {
  it('ignores capitals and spaces at the ends', () => {
    expect(nameKey('Gym')).toBe(nameKey('gym'))
    expect(nameKey('GYm')).toBe(nameKey(' Gym '))
  })
  it('keeps spaces and characters inside the name', () => {
    expect(nameKey('Gym2')).not.toBe(nameKey('Gym'))
    expect(nameKey('Gy m')).not.toBe(nameKey('Gym'))
  })
})
