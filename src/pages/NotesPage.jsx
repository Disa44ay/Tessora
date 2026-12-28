import { useEffect, useRef, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addNote, deleteNote, editNote, loadNotes } from '../controllers/notes.js'
import { DELETE_CANCELLED, emptyNotesMessage, noteMessage } from '../lib/messages.js'

// Optional title and a required body. Used to add a note and to edit one.
function NoteForm({ note, submitLabel, onSubmit, onCancel }) {
  const [title, setTitle] = useState(note?.title ?? '')
  const [body, setBody] = useState(note?.body ?? '')
  useUnsavedGuard(note ? 'note-edit-form' : 'note-add', !note && Boolean(title || body))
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

  // Every read goes through here, and only the newest one may set the list. refresh() runs after an add, edit or delete that may finish
  // late, so it reads the search text as it is now, not as it was when the button was clicked.
  const latest = useRef(0)
  const current = useRef(query)
  current.current = query
  const load = () => {
    const mine = ++latest.current
    return loadNotes(current.current).then((found) => {
      if (mine === latest.current) setNotes(found)
    })
  }
  const refresh = load
  useEffect(() => {
    load()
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
    if (!confirm('Confirm delete?')) return show(DELETE_CANCELLED)
    show(noteMessage(await deleteNote(note.id), 'delete'))
    refresh()
  }

  return (
    <section>
      <h2>Notes</h2>
      <div className="split">
      <NoteForm submitLabel="Add Note" onSubmit={add} />
      <div>
      <label>
        Search <input type="search" value={query} onInput={(e) => setQuery(e.target.value)} />
      </label>
      {notes && <p>{emptyNotesMessage(notes.length, query)}</p>}
      <ul>
        {(notes ?? []).map((note) => (
          <li key={note.id}>
            {note.title && <strong>{note.title}</strong>}
            <div style="white-space: pre-wrap">{note.body}</div>
            <button onClick={() => setEditing(note)}>Edit</button> <button className="danger" onClick={() => remove(note)}>Delete</button>
          </li>
        ))}
      </ul>
      </div>
      </div>
      {editing && (
        <EditDialog title="Edit note" show={show} onClose={() => setEditing(null)}>
          {(close) => <NoteForm key={editing.id} note={editing} submitLabel="Save Changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
