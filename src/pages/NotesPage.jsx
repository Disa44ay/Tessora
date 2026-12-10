import { useEffect, useState } from 'preact/hooks'
import { addNote, deleteNote, editNote, loadNotes } from '../controllers/notes.js'
import { emptyNotesMessage, noteMessage } from '../lib/messages.js'

// Optional title and a required body. Used to add a note and to edit one.
function NoteForm({ note, submitLabel, onSubmit, onCancel }) {
  const [title, setTitle] = useState(note?.title ?? '')
  const [body, setBody] = useState(note?.body ?? '')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({ title, body }).then((saved) => {
          if (saved && !note) {
            setTitle('')
            setBody('')
          }
        })
      }}
    >
      <label>
        Title <input value={title} onInput={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Note <textarea value={body} onInput={(e) => setBody(e.target.value)} />
      </label>
      <button type="submit">{submitLabel}</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

export function NotesPage({ show }) {
  const [notes, setNotes] = useState(null) // null until the first read
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState(null)

  const refresh = () => loadNotes(query).then(setNotes)
  // A slow read for an older search must not replace the list for a newer one.
  useEffect(() => {
    let stale = false
    loadNotes(query).then((found) => {
      if (!stale) setNotes(found)
    })
    return () => {
      stale = true
    }
  }, [query])

  async function add(fields) {
    const result = await addNote(fields)
    show(noteMessage(result, 'add'))
    if (result.status === 'saved') refresh()
    return result.status === 'saved'
  }

  async function edit(id, fields) {
    const result = await editNote(id, fields)
    show(noteMessage(result, 'edit'))
    if (result.status === 'saved') setEditing(null)
    refresh()
    return result.status === 'saved'
  }

  async function remove(note) {
    if (!confirm('Confirm delete?')) return
    show(noteMessage(await deleteNote(note.id), 'delete'))
    refresh()
  }

  return (
    <section>
      <h2>Notes</h2>
      <NoteForm submitLabel="Add note" onSubmit={add} />
      <label>
        Search <input type="search" value={query} onInput={(e) => setQuery(e.target.value)} />
      </label>
      {notes && <p>{emptyNotesMessage(notes.length, query)}</p>}
      <ul>
        {(notes ?? []).map((note) => (
          <li key={note.id}>
            {note.title && <strong>{note.title}</strong>}
            <div style="white-space: pre-wrap">{note.body}</div>
            <button onClick={() => setEditing(note)}>Edit</button> <button onClick={() => remove(note)}>Delete</button>
          </li>
        ))}
      </ul>
      {editing && <NoteForm key={editing.id} note={editing} submitLabel="Save changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={() => setEditing(null)} />}
    </section>
  )
}
