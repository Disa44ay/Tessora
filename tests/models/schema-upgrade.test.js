import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'

describe('schema v1 to v2', () => {
  it('keeps meta rows and adds the new tables', async () => {
    // A browser that already ran the Task 1 build holds a v1 database with only `meta`.
    const old = new Dexie('app')
    old.version(1).stores({ meta: 'key' })
    await old.meta.put({ key: 'persist_granted', value: true })
    old.close()

    const { db } = await import('../../src/models/schema.js')
    await db.open()

    expect(await db.meta.get('persist_granted')).toEqual({ key: 'persist_granted', value: true })
    const names = db.tables.map((t) => t.name).sort()
    expect(names).toEqual(
      ['categories', 'habit_logs', 'habits', 'meta', 'money', 'notes', 'snapshots', 'tasks', 'undo_log'],
    )
    db.close()
  })
})
