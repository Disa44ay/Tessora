import { setTick } from '../controllers/habits.js'
import { tickMessage } from '../lib/messages.js'
import { StarterChips } from './StarterChips.jsx'

// D79, mockup 02: the starter chips, then one row per started habit with the last 7 days ending today.
// A day before a habit's start has no box, as on the Habits grid. Messages are the existing habit and tick ones.
export function DailyHabits({ habits, today, show, onChanged }) {
  const weekday = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })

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
      <StarterChips names={habits.names} today={today} show={show} onChanged={onChanged} />
    </article>
  )
}
