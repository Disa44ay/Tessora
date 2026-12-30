import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { exportAll, exportFileName, saveExport } from '../../src/controllers/export.js'
import { parseBackup, validateFile } from '../../src/lib/validate.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { add, softDelete } from '../../src/models/repo.js'
import { db, USER_TABLES } from '../../src/models/schema.js'

const NOW = new Date('2026-12-08T04:05:06.007Z')

async function fillAll() {
  await add('tasks', { title: 'Pay rent', due: '2026-12-10T09:00:00Z', done: false })
  await add('notes', { body: 'text' })
  await add('money', { kind: 'expense', amount_minor: 10050, currency: 'BDT', description: 'lunch', category: 'food', occurred_at: '2026-12-06T10:00:00Z' })
  await add('categories', { name: 'pets', kind: 'expense' })
  const habit = await add('habits', { name: 'gym', start_date: '2026-01-01', end_date: '2027-12-31' })
  await add('habit_logs', { habit_id: habit.id, date: '2026-12-06', done: true })
}

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('exportAll', () => {
  it('has the documented shape when the app is empty', async () => {
    expect(await exportAll(NOW)).toEqual({
      app: 'tessora',
      schema_version: 2,
      exported_at: '2026-12-08T04:05:06.007Z',
      settings: { country: null, currency: null },
      data: { tasks: [], notes: [], money: [], categories: [], habits: [], habit_logs: [] },
    })
  })

  it('exports country and currency, and no other device setting', async () => {
    await setMeta('country', 'Bangladesh')
    await setMeta('currency', 'BDT')
    await setMeta('storage_folder', 'a handle')
    await setMeta('persist_granted', true)
    const file = await exportAll(NOW)
    expect(file.settings).toEqual({ country: 'Bangladesh', currency: 'BDT' })
    expect(Object.keys(file.data).sort()).toEqual([...USER_TABLES].sort())
    expect(JSON.stringify(file)).not.toContain('a handle')
  })

  it('includes soft-deleted rows with their times (D39)', async () => {
    const note = await add('notes', { body: 'gone' })
    await softDelete('notes', note.id)
    const [row] = (await exportAll(NOW)).data.notes
    expect(row.deleted_at).not.toBeNull()
    expect(row.created_at).toBe(note.created_at)
    expect(row.updated_at).toBe(row.deleted_at)
  })

  it('produces a file that import accepts', async () => {
    await fillAll()
    const file = parseBackup(JSON.stringify(await exportAll(NOW)))
    expect(() => validateFile(file)).not.toThrow()
    for (const table of USER_TABLES) expect(file.data[table]).toHaveLength(1)
  })
})

describe('exportFileName', () => {
  it('uses device local time down to seconds, zero padded (D44)', () => {
    expect(exportFileName(new Date(2026, 0, 2, 3, 4, 5))).toBe('tessora-export-2026-01-02-030405.json')
    expect(exportFileName(new Date(2026, 11, 31, 23, 59, 59))).toBe('tessora-export-2026-12-31-235959.json')
  })
})

describe('saveExport', () => {
  let anchor
  let blobs

  function stubDownload() {
    anchor = { click: vi.fn() }
    blobs = []
    vi.stubGlobal('document', { createElement: () => anchor })
    vi.spyOn(URL, 'createObjectURL').mockImplementation((blob) => {
      blobs.push(blob)
      return 'blob:x'
    })
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
  }

  it('keeps the download link alive after the click so the browser can read it (D57)', async () => {
    stubDownload()
    vi.stubGlobal('navigator', {})
    const out = await saveExport(NOW)
    expect(out.status).toBe('downloaded')
    expect(anchor.click).toHaveBeenCalled()
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })

  it('shares the file where sharing a file works', async () => {
    stubDownload()
    const share = vi.fn(async () => {})
    vi.stubGlobal('navigator', { canShare: () => true, share })
    const out = await saveExport(NOW)
    expect(out.status).toBe('shared')
    const [{ files }] = share.mock.calls[0]
    expect(files[0].name).toBe(out.name)
    expect(JSON.parse(await files[0].text()).app).toBe('tessora')
    expect(anchor.click).not.toHaveBeenCalled()
    expect(await getMeta('last_export_at')).toBe(NOW.toISOString())
  })

  it.each([
    ['has no share support', {}],
    ['cannot share this file', { canShare: () => false, share: vi.fn() }],
    [
      'fails while sharing',
      {
        canShare: () => true,
        share: async () => {
          throw new DOMException('no', 'NotAllowedError')
        },
      },
    ],
  ])('downloads when the browser %s', async (_name, nav) => {
    stubDownload()
    vi.stubGlobal('navigator', nav)
    const out = await saveExport(NOW)
    expect(out.status).toBe('downloaded')
    expect(anchor.download).toBe(out.name)
    expect(anchor.href).toBe('blob:x')
    expect(anchor.click).toHaveBeenCalledOnce()
    expect(JSON.parse(await blobs[0].text()).app).toBe('tessora')
    expect(await getMeta('last_export_at')).toBe(NOW.toISOString())
  })

  it('does nothing more when the user closes the share sheet', async () => {
    stubDownload()
    vi.stubGlobal('navigator', {
      canShare: () => true,
      share: async () => {
        throw new DOMException('closed', 'AbortError')
      },
    })
    expect((await saveExport(NOW)).status).toBe('cancelled')
    expect(anchor.click).not.toHaveBeenCalled()
    expect(await getMeta('last_export_at')).toBeUndefined()
  })

  it('does not record an export that failed', async () => {
    vi.stubGlobal('navigator', {})
    vi.stubGlobal('document', {
      createElement: () => {
        throw new Error('boom')
      },
    })
    await expect(saveExport(NOW)).rejects.toThrow('boom')
    expect(await getMeta('last_export_at')).toBeUndefined()
  })

  it('shares nothing and records nothing when its own data is invalid', async () => {
    stubDownload()
    await add('notes', { body: 'fine' })
    await db.notes.put({ ...(await db.notes.toArray())[0], id: 'x', created_at: '2026-12-01T00:00:00.000Z', body: '' })
    expect(await saveExport(NOW)).toEqual({ status: 'failed', name: exportFileName(NOW), message: 'The backup could not be saved. Your data in the app is safe.' })
    expect(anchor.click).not.toHaveBeenCalled()
    expect(await getMeta('last_export_at')).toBeUndefined()
  })
})
