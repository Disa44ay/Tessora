import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addNote, deleteNote, editNote, loadNotes } from '../../src/controllers/notes.js'
import { getMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

// Each rejected case returns its own stable reason; the screen turns it into a message (D42, rule 4).
describe('addNote', () => {
  it('saves a note with a title and a body and marks the backup pending', async () => {
    const out = await addNote({ title: 'Shopping', body: 'milk' })
    expect(out.status).toBe('saved')
    expect(out.note).toMatchObject({ title: 'Shopping', body: 'milk' })
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it('saves a note with no title (F7: the title is optional)', async () => {
    expect((await addNote({ body: 'milk' })).note.title).toBe('')
    expect((await addNote({ title: null, body: 'eggs' })).note.title).toBe('')
  })
  it('keeps the text exactly as typed, with new lines and spaces', async () => {
    const out = await addNote({ title: ' a ', body: 'line 1\n  line 2 ' })
    expect(out.note).toMatchObject({ title: ' a ', body: 'line 1\n  line 2 ' })
  })
  it.each([[''], ['   '], ['\n\t'], [undefined], [null]])('rejects a blank body %j and saves nothing', async (body) => {
    expect(await addNote({ title: 'x', body })).toEqual({ status: 'rejected', reason: 'blank_body' })
    expect(await db.notes.count()).toBe(0)
  })
})

describe('editNote', () => {
  it('changes the title and the body and sets updated_at', async () => {
    const { note } = await addNote({ title: 'a', body: 'b' })
    const out = await editNote(note.id, { title: 'A', body: 'B' })
    expect(out.status).toBe('saved')
    expect(out.note).toMatchObject({ title: 'A', body: 'B' })
    expect(out.note.updated_at >= note.updated_at).toBe(true)
  })
  it('changes only what is given, and can clear the title', async () => {
    const { note } = await addNote({ title: 'a', body: 'b' })
    expect((await editNote(note.id, { body: 'c' })).note).toMatchObject({ title: 'a', body: 'c' })
    expect((await editNote(note.id, { title: '' })).note).toMatchObject({ title: '', body: 'c' })
  })
  it('rejects a blank body and changes nothing', async () => {
    const { note } = await addNote({ title: 'a', body: 'b' })
    expect(await editNote(note.id, { body: '  ' })).toEqual({ status: 'rejected', reason: 'blank_body' })
    expect((await db.notes.get(note.id)).body).toBe('b')
  })
  it('says so when the note no longer exists', async () => {
    const { note } = await addNote({ body: 'b' })
    await deleteNote(note.id)
    expect(await editNote(note.id, { body: 'x' })).toEqual({ status: 'rejected', reason: 'no_note' })
    expect(await editNote('missing', { body: 'x' })).toEqual({ status: 'rejected', reason: 'no_note' })
  })
})

describe('deleteNote', () => {
  it('soft deletes: the row stays, the list hides it (core rule 6)', async () => {
    const { note } = await addNote({ body: 'b' })
    expect(await deleteNote(note.id)).toEqual({ status: 'deleted' })
    expect((await db.notes.get(note.id)).deleted_at).not.toBeNull()
    expect(await loadNotes()).toEqual([])
  })
  it('says so when the note no longer exists', async () => {
    const { note } = await addNote({ body: 'b' })
    await deleteNote(note.id)
    expect(await deleteNote(note.id)).toEqual({ status: 'rejected', reason: 'no_note' })
  })
})

describe('loadNotes', () => {
  it('lists the newest edit first and finds text in the title or the body', async () => {
    const a = await addNote({ title: 'Shopping', body: 'milk' })
    await addNote({ title: '', body: 'call the bank' })
    await addNote({ title: 'Ideas', body: 'something' })
    await new Promise((r) => setTimeout(r, 20)) // updated_at has millisecond resolution: let the clock move on before the edit
    await editNote(a.note.id, { body: 'milk and eggs' }) // edited last, so first
    expect((await loadNotes()).map((n) => n.body)).toEqual(['milk and eggs', 'something', 'call the bank'])
    expect((await loadNotes('shopping')).map((n) => n.title)).toEqual(['Shopping'])
    expect((await loadNotes('BANK')).map((n) => n.body)).toEqual(['call the bank'])
    expect(await loadNotes('zzz')).toEqual([])
  })
  it('lists everything for an empty search', async () => {
    await addNote({ body: 'a' })
    await addNote({ body: 'b' })
    expect(await loadNotes('')).toHaveLength(2)
    expect(await loadNotes()).toHaveLength(2)
  })
})
