import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { HabitsArt } from '../components/HabitsArt.jsx'
import { StarterChips } from '../components/StarterChips.jsx'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addHabit, deleteHabit, editHabit, firstTickDate, loadMonth, setTick } from '../controllers/habits.js'
import { dayTitle, localDate, monthTitle } from '../lib/date.js'
import { statsFor } from '../lib/habit-stats.js'
import { inHabitDates } from '../lib/habits.js'
import { checkinsText, DELETE_CANCELLED, habitMessage, habitsStatusText, NO_HABITS_THIS_MONTH, percentText, tickMessage } from '../lib/messages.js'

// Name and start date (user, 2026-12-26: no end date). A new habit starts today; Edit shows the start date.
function HabitForm({ habit, submitLabel, onSubmit, onCancel, nameRef }) {
  const [name, setName] = useState(habit?.name ?? '')
  const [start, setStart] = useState(habit?.start_date ?? localDate(new Date()))
  useUnsavedGuard(habit ? 'habit-edit-form' : 'habit-add', !habit && Boolean(name)) // the start date begins as today, so it does not count
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSubmit({ name, start_date: start }).then((saved) => {
          if (saved && !habit) {
            setName('')
            setStart(localDate(new Date()))
          }
        })
      }}
    >
      <label>
        Habit <input ref={nameRef} value={name} onInput={(e) => setName(e.target.value)} />
      </label>
      {habit && (
        <label>
          Start <input type="date" value={start} onInput={(e) => setStart(e.target.value)} />
        </label>
      )}
      <button type="submit">{submitLabel}</button>
      {onCancel && (
        <button type="button" onClick={onCancel}>
          Cancel
        </button>
      )}
    </form>
  )
}

const Chevron = ({ d }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

export function HabitsPage({ show, onStatus = () => {} }) {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState(null) // null until the first read, so no zero shows before the real figures
  const [editing, setEditing] = useState(null)
  const today = localDate(now)
  const nameField = useRef(null)
  const grid = useRef(null)
  // The title and figures come from the month that was read, so they never disagree while the next one loads.
  const title = data && monthTitle(data.year, data.month)
  const { overall } = data ? statsFor(data.habits, data.ticks, data.days, today) : {}
  const active = data ? data.live.filter((h) => h.start_date <= today).length : 0 // D79: habits that have started

  const refresh = () => loadMonth(year, month).then(setData)
  useEffect(() => {
    refresh()
  }, [year, month])

  const status = data ? habitsStatusText(data.habits.length, title) : ''
  useEffect(() => {
    onStatus(status)
    return () => onStatus('')
  }, [status])

  // User, 2026-12-30: when the current month opens, today is the first day beside the habit names, the earlier days are off to the left (scroll left for them)
  // and the days after today follow on the right. Near month end the page is too short to scroll that far, so a blank spacer after the table adds just enough room.
  // Set before painting, only when the month changes, so a tick never moves it. Other months get no spacer.
  useLayoutEffect(() => {
    const box = grid.current
    const cell = box?.querySelector('[data-today]')
    const spacer = box?.querySelector('.grid-end')
    if (!cell || !spacer) {
      if (spacer) spacer.style.width = '0'
      return
    }
    const target = cell.offsetLeft - box.querySelector('thead th').offsetWidth
    spacer.style.width = `calc(100% + ${target}px)`
    box.scrollLeft = target
  }, [title])

  // D79: the form stays on the page; New Habit brings it into view with the cursor in it.
  function newHabit() {
    nameField.current.scrollIntoView({ block: 'center' })
    nameField.current.focus({ preventScroll: true })
  }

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

  // A habit with no start date (older data) opens with its earliest tick's day, found before the box opens so it cannot overwrite typing.
  async function openEdit(habit) {
    const suggested = habit.start_date ? null : await firstTickDate(habit.id)
    setEditing(suggested ? { ...habit, start_date: suggested } : habit)
  }

  async function remove(habit) {
    if (!confirm('Confirm delete?')) return show(DELETE_CANCELLED)
    show(habitMessage(await deleteHabit(habit.id), 'delete'))
    refresh()
  }

  async function tick(habit, day, done) {
    show(tickMessage(await setTick(habit.id, day, done, today), day, done))
    refresh()
  }

  return (
    <section>
      <div className="title-row habits-title">
        <h2>Habits</h2>
        <div className="month-nav">
          <button type="button" aria-label="Previous Month" onClick={() => moveMonth(-1)}>
            <Chevron d="M15 5 L8 12 L15 19" />
          </button>
          <span className="month-title">{title}</span>
          <button type="button" aria-label="Next Month" onClick={() => moveMonth(1)}>
            <Chevron d="M9 5 L16 12 L9 19" />
          </button>
        </div>
        <button type="button" className="prominent" onClick={newHabit}>
          New Habit
        </button>
      </div>
      <HabitForm submitLabel="Add Habit" onSubmit={add} nameRef={nameField} />
      {data && (
        <>
          <div className="habit-stats">
            <article className="card">
              <h3>
                <span className="only-wide">Monthly </span>
                <span>Completion</span>
              </h3>
              <p className="figure">{percentText(overall.percent)}</p>
              <p className="meta only-wide">{checkinsText(overall.ticked, overall.countable)}</p>
              <span className="bar only-wide" aria-hidden="true">
                <span className="bar-fill bar-income" style={{ width: `${overall.percent ?? 0}%` }} />
              </span>
            </article>
            <article className="card">
              <h3>
                <span>Active</span>
                <span className="only-wide"> Habits</span>
              </h3>
              <p className="figure">
                {active}
                <span className="only-wide"> Active</span>
              </p>
            </article>
            <article className="card only-wide">
              <h3>Today's Window</h3>
              <p className="figure">{dayTitle(today)}</p>
              <p className="meta">Tap any day cell</p>
            </article>
          </div>
          <div className="card habit-matrix">
            <div className="habit-days">
              <h3>Habit Matrix &amp; Starter Rituals</h3>
              <div className="grid" ref={grid}>
                <table>
                  <thead>
                    <tr>
                      <th>Habit</th>
                      {data.days.map((day) => (
                        <th key={day} data-today={day === today || undefined}>
                          {day.slice(8)}
                          {day === today && <span className="today-label">Today</span>}
                        </th>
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
                            {inHabitDates(habit, day) && (
                              <input
                                type="checkbox"
                                aria-label={`${habit.name} ${day}`}
                                checked={data.ticks.get(habit.id)?.has(day) ?? false}
                                onChange={(e) => tick(habit, day, e.target.checked)}
                              />
                            )}
                          </td>
                        ))}
                        <td>
                          <button onClick={() => openEdit(habit)}>Edit</button> <button className="danger" onClick={() => remove(habit)}>Delete</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div className="grid-end" aria-hidden="true" />
              </div>
              {data.habits.length === 0 && <p>{NO_HABITS_THIS_MONTH}</p>}
            </div>
            <div className="habit-starters">
              <HabitsArt />
              <p className="rhythm">Build a gentle rhythm</p>
              <StarterChips names={data.live.map((h) => h.name)} today={today} show={show} onChanged={refresh} />
            </div>
          </div>
        </>
      )}
      {editing && (
        <EditDialog title="Edit habit" show={show} onClose={() => setEditing(null)}>
          {(close) => <HabitForm key={editing.id} habit={editing} submitLabel="Save Changes" onSubmit={(fields) => edit(editing.id, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
