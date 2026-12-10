import { matchesSearch, sortNotes } from '../lib/notes.js'
import { add, list, softDelete, update } from '../models/repo.js'

// Note screens call these (ROADMAP Task 7). A rejected case returns { status: 'rejected', reason } with a stable reason;
// the screen turns the reason into a message (D42). Text is kept exactly as typed.
const rejected = (reason) => ({ status: 'rejected', reason })
const isGone = (e) => e.message === 'This entry no longer exists.'
const blank = (body) => typeof body !== 'string' || !body.trim()
const titleOf = (title) => (typeof title === 'string' ? title : '')

export async function addNote({ title, body }) {
  if (blank(body)) return rejected('blank_body')
  return { status: 'saved', note: await add('notes', { title: titleOf(title), body }) }
}

// A field left out stays as saved. The title can be cleared with ''.
export async function editNote(id, { title, body }) {
  if (!(await list('notes')).some((n) => n.id === id)) return rejected('no_note')
  const patch = {}
  if (title !== undefined) patch.title = titleOf(title)
  if (body !== undefined) {
    if (blank(body)) return rejected('blank_body')
    patch.body = body
  }
  try {
    return { status: 'saved', note: await update('notes', id, patch) }
  } catch (e) {
    if (isGone(e)) return rejected('no_note')
    throw e
  }
}

// The screen asks "Confirm delete?" first (core rule 4).
export async function deleteNote(id) {
  try {
    await softDelete('notes', id)
    return { status: 'deleted' }
  } catch (e) {
    if (isGone(e)) return rejected('no_note')
    throw e
  }
}

// Newest edit first; a search keeps the notes whose title or body contains the text.
export async function loadNotes(query) {
  return sortNotes(await list('notes', (n) => matchesSearch(n, query)))
}
