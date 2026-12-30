import { useEffect, useRef, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { Icon } from '../components/NavBar.jsx'
import { NotesArt } from '../components/NotesArt.jsx'
import { useOneAtATime } from '../components/useOneAtATime.js'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addNote, deleteNote, editNote, loadNotes } from '../controllers/notes.js'
import { DELETE_CANCELLED, emptyNotesMessage, noteMessage, NOTES_STATUS, notesCountText, TEMPLATE_ADDED } from '../lib/messages.js'
import { matchesSearch, NOTE_TEMPLATES } from '../lib/notes.js'

const EMPTY = { title: '', body: '' }

// Optional title and a required body. Used to add a note and to edit one; the page holds the text, so a template can fill it.
function NoteForm({ note, onChange, onSubmit, onCancel, bodyRef }) {
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit()
      }}
    >
      {!onCancel && <h3>New Note</h3>}
      <label>
        Title (optional) <input placeholder="Untitled note" value={note.title} onInput={(e) => onChange({ ...note, title: e.target.value })} />
      </label>
      <label>
        Body (required){' '}
        <textarea className="lined" ref={bodyRef} placeholder="Write a thought, checklist, or reference..." value={note.body} onInput={(e) => onChange({ ...note, body: e.target.value })} />
      </label>
      {!onCancel && <p className="meta only-wide">Preserves exact line breaks and spacing</p>}
      <button type="submit">{onCancel ? 'Save Changes' : 'Save Note'}</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

export function NotesPage({ show, onStatus = () => {} }) {
  const [notes, setNotes] = useState(null) // null until the first read
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState(EMPTY)
  const [editing, setEditing] = useState(null)
  const once = useOneAtATime()
  const bodyRef = useRef(null)
  useUnsavedGuard('note-add', Boolean(draft.title || draft.body))

  const refresh = () => loadNotes('').then(setNotes)
  useEffect(() => {
    refresh()
    onStatus(NOTES_STATUS)
    return () => onStatus('')
  }, [])

  const found = (notes ?? []).filter((n) => matchesSearch(n, query))

  async function add() {
    const result = await addNote(draft)
    show(noteMessage(result, 'add'))
    if (result.status !== 'saved') return
    setDraft(EMPTY)
    refresh()
  }

  async function edit() {
    const result = await editNote(editing.id, editing)
    show(noteMessage(result, 'edit'))
    if (result.status === 'saved') setEditing(null)
    refresh()
  }

  async function remove(note) {
    if (!confirm('Confirm delete?')) return show(DELETE_CANCELLED)
    show(noteMessage(await deleteNote(note.id), 'delete'))
    refresh()
  }

  // D78: a template fills the form and saves nothing. Typed text is never replaced without asking.
  function applyTemplate(body) {
    if (draft.body.trim() && !confirm('Discard changes?')) return
    setDraft({ ...draft, body })
    show(TEMPLATE_ADDED)
    bodyRef.current.focus()
  }

  // D95: on a phone the keyboard covers the lower half, so the search box moves up under the header and leaves room for the results.
  function search(e) {
    setQuery(e.target.value)
    if (matchMedia('(max-width: 899.98px)').matches) e.target.scrollIntoView({ block: 'start' })
  }

  return (
    <section>
      <div className="title-row page-title">
        <h2>Notes</h2>
        {notes && <span className="status-pill only-wide">{notesCountText(notes.length)}</span>}
      </div>
      <div className="search">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <circle cx="11" cy="11" r="7" />
          <path d="M16 16 L21 21" />
        </svg>
        <input type="search" aria-label="Search notes" placeholder="Search notes..." value={query} onInput={search} />
      </div>
      <div className={query.trim() ? 'split searching' : 'split'}>
        <NoteForm note={draft} onChange={setDraft} onSubmit={once(add)} bodyRef={bodyRef} />
        {notes && (
          <div className="stack">
            <h3>Saved Notes · {found.length}</h3>
            {notes.length === 0 && !query.trim() && (
              <div className="card notebook">
                <div>
                  <strong>Your local notebook is ready</strong>
                  <p className="meta">Create a note on the left or get started with a template below.</p>
                </div>
                <NotesArt />
              </div>
            )}
            {found.length === 0 && <p className={query.trim() ? 'meta' : 'meta only-narrow'}>{emptyNotesMessage(0, query)}</p>}
            {found.length > 0 && (
              <div className="card list-card">
                <ul>
                  {found.map((note) => (
                    <li key={note.id}>
                      <div className="row-text">
                        {note.title && <strong>{note.title}</strong>}
                        <div className="note-body">{note.body}</div>
                      </div>
                      <span className="row-actions">
                        <button onClick={() => setEditing(note)}>Edit</button> <button className="danger" onClick={() => remove(note)}>Delete</button>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            <h3>Starter Templates</h3>
            {NOTE_TEMPLATES.map(({ name, hint, body }) => (
              <div key={name} className="template">
                <div className="row-text">
                  <strong>{name}</strong>
                  <p className="meta">{hint}</p>
                </div>
                <button aria-label={`Use Template: ${name}`} onClick={() => applyTemplate(body)}>
                  <span className="only-wide">Use Template</span>
                  <span className="only-narrow">
                    <Icon id="notes" />
                  </span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
      {editing && (
        <EditDialog title="Edit note" show={show} onClose={() => setEditing(null)}>
          {(close) => <NoteForm note={editing} onChange={setEditing} onSubmit={edit} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
