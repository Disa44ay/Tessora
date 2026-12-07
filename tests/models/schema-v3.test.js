import 'fake-indexeddb/auto'
import Dexie from 'dexie'
import { describe, expect, it } from 'vitest'

describe('schema v2 to v3', () => {
  it('drops undo_log and keeps every other row', async () => {
    // A browser that ran the Task 2 build holds a v2 database, including an undo_log.
    const old = new Dexie('tessora')
    old.version(1).stores({ meta: 'key' })
    old.version(2).stores({
      tasks: 'id',
      notes: 'id',
      money: 'id',
      categories: 'id',
      habits: 'id',
      habit_logs: 'id, [habit_id+date]',
      snapshots: 'id',
      undo_log: '++seq',
    })
    await old.meta.put({ key: 'persist_granted', value: true })
    const row = { id: 'm1', amount_minor: 10050, currency: 'BDT', deleted_at: null }
    await old.table('money').put(row)
    await old.table('undo_log').add({ table: 'money', id: 'm1', op: 'add', before: null })
    old.close()

    const { db } = await import('../../src/models/schema.js')
    await db.open()

    expect(await db.meta.get('persist_granted')).toEqual({ key: 'persist_granted', value: true })
    expect(await db.money.get('m1')).toEqual(row)
    expect(db.tables.map((t) => t.name)).not.toContain('undo_log')
    db.close()

    // Reading the raw database, with no schema given, shows the store is really gone.
    const raw = await new Dexie('tessora').open()
    expect(raw.tables.map((t) => t.name)).not.toContain('undo_log')
    raw.close()
  })
})
