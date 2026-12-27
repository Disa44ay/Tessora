import { addHabit, setTick } from '../controllers/habits.js'
import { STARTER_HABITS } from '../lib/habits.js'
import { habitMessage, tickMessage } from '../lib/messages.js'
import { nameKey } from '../lib/names.js'

// D79, mockup 02: the starter chips, then one row per started habit with the last 7 days ending today.
// A day before a habit's start has no box, as on the Habits grid. Messages are the existing habit and tick ones.
export function DailyHabits({ habits, today, show, onChanged }) {
  const taken = new Set(habits.names.map(nameKey))
  const chips = STARTER_HABITS.filter((name) => !taken.has(nameKey(name))) // D78: a chip hides once its habit exists
  const weekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

  async function addStarter(name) {
    const result = await addHabit({ name, start_date: today })
    show(habitMessage(result, 'add'))
    if (result.status === 'saved') onChanged()
  }

  async function tick(row, day, done) {
    show(tickMessage(await setTick(row.id, day, done, today), day, done))
    onChanged()
  }

  return (
    <article className="card daily-card">
      <h3>Daily Habits</h3>
      <div className="daily-grid">
        <div className="daily-head" aria-hidden="true">
          <span className="daily-name" />
          {habits.week.map((d) => (
            <span key={d.day} className="daily-cell">
              {weekday(d.day)}
            </span>
          ))}
        </div>
        {habits.rows.length === 0 && (
          <>
            <div className="daily-empty" aria-hidden="true">
              <span className="daily-name" />
              {habits.week.map((d) => (
                <span key={d.day} className="daily-cell">
                  <span className="daily-empty-box" />
                </span>
              ))}
            </div>
            <p className="meta daily-hint">Start with one gentle daily ritual</p>
          </>
        )}
        {habits.rows.map((row) => (
            <div key={row.id} className="daily-row" role="group" aria-label={row.name}>
              <span className="daily-name">{row.name}</span>
              {row.days.map((d) => (
                <span key={d.day} className="daily-cell">
                  {d.counted && <input type="checkbox" aria-label={`${row.name} ${d.day}`} checked={d.ticked} onChange={(e) => tick(row, d.day, e.target.checked)} />}
                </span>
              ))}
            </div>
        ))}
      </div>
      {chips.length > 0 && (
        <div className="chips">
          {chips.map((name) => (
            <button key={name} type="button" className="chip" onClick={() => addStarter(name)}>
              + {name}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
