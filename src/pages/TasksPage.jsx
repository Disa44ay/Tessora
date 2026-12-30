import { useEffect, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { TodoArt } from '../components/TodoArt.jsx'
import { useOneAtATime } from '../components/useOneAtATime.js'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addTask, deleteTask, editTask, loadTasks, setDone } from '../controllers/tasks.js'
import { DELETE_CANCELLED, taskCountsText, taskMessage, TASKS_EMPTY, tasksStatusText } from '../lib/messages.js'
import { localParts } from '../lib/tasks.js'

// Text, date and time. Used to add a to-do and to edit one; all three are required.
function TaskForm({ task, submitLabel, onSubmit, onCancel }) {
  const parts = task ? localParts(task.due) : { day: '', time: '' }
  const [title, setTitle] = useState(task?.title ?? '')
  const [day, setDay] = useState(parts.day)
  const [time, setTime] = useState(parts.time)
  useUnsavedGuard(task ? 'todo-edit-form' : 'todo-add', !task && Boolean(title || day || time)) // an Edit box is guarded by the box
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({ title, day, time }).then((saved) => {
          if (saved && !task) {
            setTitle('')
            setDay('')
            setTime('')
          }
        })
      }}
    >
      {!task && <h3>New To-do</h3>}
      <label>
        Task <input placeholder="Enter task title..." value={title} onInput={(e) => setTitle(e.target.value)} />
      </label>
      <div className="due-fields">
        <label>
          Due Date <input type="date" value={day} onInput={(e) => setDay(e.target.value)} />
        </label>
        <label>
          Due Time <input type="time" value={time} onInput={(e) => setTime(e.target.value)} />
        </label>
      </div>
      {!task && <p className="meta only-wide">Every task includes a due date and time</p>}
      <button type="submit">{submitLabel}</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

// The three cards in screen order (D63). note shows on desktop only.
const GROUPS = [
  { status: 'pending', name: 'Pending', note: ' · Earliest Due First' },
  { status: 'not_done', name: 'Not Done', note: ' · >24h Overdue' },
  { status: 'done', name: 'Done', note: '' },
]

export function TasksPage({ show, onStatus = () => {} }) {
  const [data, setData] = useState(null) // null until the first read, so no zero shows before the real counts
  const [editing, setEditing] = useState(null)
  const once = useOneAtATime()

  const refresh = () => loadTasks(new Date()).then(setData)
  // A to-do becomes due or not done as time passes, so read again when the user comes back to the app.
  useEffect(() => {
    refresh()
    const onReturn = () => !document.hidden && refresh()
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [])

  useEffect(() => {
    if (data) onStatus(tasksStatusText(data.reminder))
    return () => onStatus('')
  }, [data])

  const inGroup = (status) => data.tasks.filter((t) => t.status === status)

  async function add(fields) {
    const result = await addTask(fields)
    show(taskMessage(result, 'add'))
    if (result.status === 'saved') refresh()
    return result.status === 'saved'
  }

  async function edit(id, fields) {
    const result = await editTask(id, fields)
    show(taskMessage(result, 'edit'))
    if (result.status === 'saved') setEditing(null)
    refresh()
    return result.status === 'saved'
  }

  async function tick(task, done) {
    show(taskMessage(await setDone(task.id, done), done ? 'tick' : 'untick'))
    refresh()
  }

  async function remove(task) {
    if (!confirm('Confirm delete?')) return show(DELETE_CANCELLED)
    show(taskMessage(await deleteTask(task.id), 'delete'))
    refresh()
  }

  return (
    <section>
      <div className="title-row page-title">
        <h2>To-dos</h2>
        {data && <span className="status-pill only-wide">{taskCountsText(...GROUPS.map((g) => inGroup(g.status).length))}</span>}
        {data && <p className="due-now only-narrow">{data.reminder} due now</p>}
      </div>
      <div className="split">
        <TaskForm submitLabel="Add To-Do" onSubmit={once(add)} />
        {data && (
          <div className="stack">
            {GROUPS.map(({ status, name, note }) => {
              const tasks = inGroup(status)
              return (
                <article key={status} className="card list-card">
                  <h3>
                    {name} ({tasks.length})<span className="only-wide">{note}</span>
                  </h3>
                  {tasks.length === 0 && (
                    <div className={status === 'pending' ? 'list-empty' : 'meta'}>
                      {status === 'pending' && <TodoArt />}
                      {TASKS_EMPTY[status]}
                    </div>
                  )}
                  <ul>
                    {tasks.map((task) => {
                      const { day, time } = localParts(task.due)
                      return (
                        <li key={task.id}>
                          <label className="tick">
                            <input type="checkbox" aria-label={`Done: ${task.title}`} checked={task.done} onChange={(e) => tick(task, e.target.checked)} />
                          </label>
                          <div className="row-text">
                            {task.title}
                            <p className="meta">
                              {day} {time}
                            </p>
                          </div>
                          <span className="row-actions">
                            <button onClick={() => setEditing(task)}>Edit</button>{' '}
                            <button className="danger" onClick={() => remove(task)}>Delete</button>
                          </span>
                        </li>
                      )
                    })}
                  </ul>
                </article>
              )
            })}
          </div>
        )}
      </div>
      {editing && (
        <EditDialog title="Edit to-do" show={show} onClose={() => setEditing(null)}>
          {(close) => <TaskForm key={editing.id} task={editing} submitLabel="Save Changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
