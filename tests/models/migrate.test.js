import { describe, expect, it } from 'vitest'
import { CURRENT_VERSION, migrate } from '../../src/models/migrate.js'

describe('migrate', () => {
  it('knows version 2 as the current version', () => {
    expect(CURRENT_VERSION).toBe(2)
  })

  it('returns a current-version file unchanged', () => {
    const file = { app: 'tessora', schema_version: 2, data: {} }
    expect(migrate(file)).toEqual({ app: 'tessora', schema_version: 2, data: {} })
  })

  it('brings a version 1 file to version 2 without changing its entries', () => {
    const data = { notes: [{ id: 'a', body: 'text' }] }
    expect(migrate({ app: 'tessora', schema_version: 1, data })).toEqual({ app: 'tessora', schema_version: 2, data })
  })

  it.each([0, -1, 1.5, 3, '1', undefined])('throws when there is no path from version %j', (version) => {
    expect(() => migrate({ schema_version: version })).toThrow()
  })
})
