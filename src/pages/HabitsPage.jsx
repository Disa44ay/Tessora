import { useEffect, useState } from 'preact/hooks'
import { addHabit, deleteHabit, editHabit, loadMonth, setTick } from '../controllers/habits.js'
import { localDate } from '../lib/date.js'
import { habitMessage, tickMessage } from '../lib/messages.js'

// Name and both dates (user, 2026-12-13). A new habit starts today and asks only for the end date; Edit shows both dates.
function HabitForm({ habit, submitLabel, onSubmit, onCancel }) {
  const [name, setName] = useState(habit?.name ?? '')
  const [start, setStart] = useState(habit?.start_date ?? localDate(new Date()))
  const [end, setEnd] = useState(habit?.end_date ?? '')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({ name, start_date: start, end_date: end }).then((saved) => {
          if (saved && !habit) {
            setName('')
            setStart(localDate(new Date()))
            setEnd('')
          }
        })
      }}
    >
      <label>
        Habit <input value={name} onInput={(e) => setName(e.target.value)} />
      </label>
      {habit && (
        <label>
          Start <input type="date" value={start} onInput={(e) => setStart(e.target.value)} />
        </label>
      )}
      <label>
        End <input type="date" value={end} onInput={(e) => setEnd(e.target.value)} />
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

export function HabitsPage({ show }) {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState({ days: [], habits: [], ticks: new Map() })
  const [editing, setEditing] = useState(null)
  const today = localDate(now)

  const refresh = () => loadMonth(year, month).then(setData)
  useEffect(() => {
    refresh()
  }, [year, month])

  function moveMonth(step) {
    const d = new Date(year, month - 1 + step, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth() + 1)
  }

  async function add(fields) {
    const result = await addHabit(fields)
    show(habitMessage(result, 'add'))
    if (result.status === 'saved') refresh()
    return result.status === 'saved'
  }

  async function edit(id, fields) {
    const result = await editHabit(id, fields)
    show(habitMessage(result, 'edit'))
    if (result.status === 'saved') setEditing(null)
    refresh()
    return result.status === 'saved'
  }

  async function remove(habit) {
    if (!confirm('Confirm delete?')) return
    show(habitMessage(await deleteHabit(habit.id), 'delete'))
    refresh()
  }

  async function tick(habit, day, done) {
    show(tickMessage(await setTick(habit.id, day, done, today), day, done))
    refresh()
  }

  return (
    <section>
      <h2>Habits</h2>
      <HabitForm submitLabel="Add Habit" onSubmit={add} />
      <p>
        <button onClick={() => moveMonth(-1)}>Previous Month</button> {year}-{String(month).padStart(2, '0')}{' '}
        <button onClick={() => moveMonth(1)}>Next Month</button>
      </p>
      <div className="grid">
      <table>
        <thead>
          <tr>
            <th>Habit</th>
            {data.days.map((day) => (
              <th key={day}>{day.slice(8)}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {data.habits.map((habit) => (
            <tr key={habit.id}>
              <th scope="row">{habit.name}</th>
              {data.days.map((day) => (
                <td key={day}>
                  <input
                    type="checkbox"
                    aria-label={`${habit.name} ${day}`}
                    checked={data.ticks.get(habit.id)?.has(day) ?? false}
                    onChange={(e) => tick(habit, day, e.target.checked)}
                  />
                </td>
              ))}
              <td>
                <button onClick={() => setEditing(habit)}>Edit</button> <button className="danger" onClick={() => remove(habit)}>Delete</button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
      {editing && (
        <HabitForm key={editing.id} habit={editing} submitLabel="Save Changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={() => setEditing(null)} />
      )}
    </section>
  )
}
