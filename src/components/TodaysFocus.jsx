import { useEffect, useState } from 'preact/hooks'
import { addTask, setDone } from '../controllers/tasks.js'
import { taskMessage } from '../lib/messages.js'
import { unsaved } from '../lib/unsaved.js'

const EMPTY_SLOTS = ['Primary Focus', 'Secondary Task', 'Quick Errand'] // mockup 02 text, D80: decorative while empty

// D79, mockup 02: the first three of today's pending to-dos in numbered slots, and a form that adds a to-do for today.
// It calls the same add and tick code as the To-dos screen and shows the same messages.
export function TodaysFocus({ focus, today, show, onChanged }) {
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('')

  // Typed text must survive an app update (the banner waits), and a draft is dropped when the user leaves Today (D80).
  useEffect(() => {
    if (title || time) unsaved.mark('today-focus')
    else unsaved.clear('today-focus')
  }, [title, time])
  useEffect(() => () => unsaved.clear('today-focus'), [])

  async function add(e) {
    e.preventDefault()
    const result = await addTask({ title, day: today, time })
    show(taskMessage(result, 'add'))
    if (result.status !== 'saved') return
    setTitle('')
    setTime('')
    onChanged()
  }

  async function tick(task) {
    show(taskMessage(await setDone(task.id, true), 'tick'))
    onChanged()
  }

  return (
    <article className="card focus-card">
      <h3>Today's Focus</h3>
      <form onSubmit={add}>
        <label>
          To-do <input value={title} placeholder="Add a task for today..." onInput={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Time <input type="time" value={time} onInput={(e) => setTime(e.target.value)} />
        </label>
        <button type="submit">Add To-Do</button>
      </form>
      <ol className="focus-slots">
        {[0, 1, 2].map((i) => {
          const task = focus[i]
          return task ? (
            <li key={task.id} className="focus-slot">
              <input type="checkbox" aria-label={`Done: ${task.title}`} onChange={() => tick(task)} /> {task.title}
            </li>
          ) : (
            <li key={`empty-${i}`} className="focus-slot focus-empty" aria-hidden="true">
              {EMPTY_SLOTS[i]}
            </li>
          )
        })}
      </ol>
    </article>
  )
}
