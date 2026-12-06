import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { db } from '../../src/models/schema.js'
import { getMeta, setMeta } from '../../src/models/meta.js'

beforeEach(async () => {
  await db.meta.clear()
})

describe('meta', () => {
  it('reads back a saved value', async () => {
    await setMeta('last_export_at', '2026-12-06T10:00:00Z')
    expect(await getMeta('last_export_at')).toBe('2026-12-06T10:00:00Z')
  })

  it('keeps false and 0 as real values', async () => {
    await setMeta('persist_granted', false)
    await setMeta('count', 0)
    expect(await getMeta('persist_granted')).toBe(false)
    expect(await getMeta('count')).toBe(0)
  })

  it('returns undefined for a missing key', async () => {
    expect(await getMeta('nope')).toBeUndefined()
  })

  it('overwrites an existing key', async () => {
    await setMeta('k', 1)
    await setMeta('k', 2)
    expect(await getMeta('k')).toBe(2)
  })
})
