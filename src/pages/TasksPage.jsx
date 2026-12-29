import { useEffect, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addTask, deleteTask, editTask, loadTasks, setDone } from '../controllers/tasks.js'
import { DELETE_CANCELLED, taskMessage } from '../lib/messages.js'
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
      <label>
        To-do <input value={title} onInput={(e) => setTitle(e.target.value)} />
      </label>
      <label>
        Date <input type="date" value={day} onInput={(e) => setDay(e.target.value)} />
      </label>
      <label>
        Time <input type="time" value={time} onInput={(e) => setTime(e.target.value)} />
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

export function TasksPage({ show }) {
  const [tasks, setTasks] = useState([])
  const [editing, setEditing] = useState(null)

  const refresh = () => loadTasks(new Date()).then((r) => setTasks(r.tasks))
  useEffect(() => {
    refresh()
  }, [])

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
      <h2>To-dos</h2>
      <div className="split">
      <TaskForm submitLabel="Add To-Do" onSubmit={add} />
      <ul>
        {tasks.map((task) => {
          const { day, time } = localParts(task.due)
          return (
            <li key={task.id}>
              <input type="checkbox" aria-label={`Done: ${task.title}`} checked={task.done} onChange={(e) => tick(task, e.target.checked)} /> {task.title} {day} {time}
              {task.status === 'not_done' && ' (not done)'} <button onClick={() => setEditing(task)}>Edit</button> <button className="danger" onClick={() => remove(task)}>Delete</button>
            </li>
          )
        })}
      </ul>
      </div>
      {editing && (
        <EditDialog title="Edit to-do" show={show} onClose={() => setEditing(null)}>
          {(close) => <TaskForm key={editing.id} task={editing} submitLabel="Save Changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
