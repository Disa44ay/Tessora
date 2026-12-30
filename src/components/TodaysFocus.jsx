import { useState } from 'preact/hooks'
import { addTask, setDone } from '../controllers/tasks.js'
import { localDate } from '../lib/date.js'
import { taskMessage } from '../lib/messages.js'
import { useOneAtATime } from './useOneAtATime.js'
import { useUnsavedGuard } from './useUnsavedGuard.js'

const EMPTY_SLOTS = ['Primary Focus', 'Secondary Task', 'Quick Errand'] // mockup 02 text, D80: decorative while empty

// D79, mockup 02: the first three of today's pending to-dos in numbered slots, and a form that adds a to-do for today.
// It calls the same add and tick code as the To-dos screen and shows the same messages.
export function TodaysFocus({ focus, show, onChanged }) {
  const [title, setTitle] = useState('')
  const [time, setTime] = useState('')
  const once = useOneAtATime()

  // Typed text must survive an app update (the banner waits), and leaving Today asks before the draft is dropped (D101).
  useUnsavedGuard('today-focus', Boolean(title || time))

  async function add() {
    const result = await addTask({ title, day: localDate(new Date()), time })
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
      <form
        onSubmit={(e) => {
          e.preventDefault() // also for an ignored second tap, or the browser would reload the page
          once(add)()
        }}
      >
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
