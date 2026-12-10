import { describe, expect, it } from 'vitest'
import { CURRENT_VERSION, migrate } from '../../src/models/migrate.js'

describe('migrate', () => {
  it('knows version 1 as the current version', () => {
    expect(CURRENT_VERSION).toBe(1)
  })

  it('returns a current-version file unchanged', () => {
    const file = { app: 'tessora', schema_version: 1, data: {} }
    expect(migrate(file)).toEqual({ app: 'tessora', schema_version: 1, data: {} })
  })

  it.each([0, -1, 1.5, 2, '1', undefined])('throws when there is no path from version %j', (version) => {
    expect(() => migrate({ schema_version: version })).toThrow()
  })
})
