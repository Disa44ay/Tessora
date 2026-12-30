import { useEffect, useState } from 'preact/hooks'
import { Amount } from '../components/Amount.jsx'
import { ChartsSection } from '../components/ChartsSection.jsx'
import { DailyHabits } from '../components/DailyHabits.jsx'
import { MoneySnapshot } from '../components/MoneySnapshot.jsx'
import { QuickAdd } from '../components/QuickAdd.jsx'
import { QuickScratchpad } from '../components/QuickScratchpad.jsx'
import { TodaysFocus } from '../components/TodaysFocus.jsx'
import { loadDay, loadHabitDashboard, loadMoneyDashboard, loadTodaySummary } from '../controllers/dashboard.js'
import { localDate } from '../lib/date.js'
import { emptyDashboardMessage, percentText } from '../lib/messages.js'

const totalsText = (totals) =>
  totals.length === 0
    ? 'no entries'
    : totals.map((t, i) => (
        <>
          {i > 0 && ' '}Income: <Amount minor={t.income} currency={t.currency} />. Expense: <Amount minor={t.expense} currency={t.currency} />.
        </>
      ))

// Read-only. Editing an entry stays on the Money screen.
export function DashboardPage({ currency, show, onPage }) {
  const now = new Date()
  const today = localDate(now)
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [habits, setHabits] = useState(null)
  const [money, setMoney] = useState(null)
  const [shown, setShown] = useState(null)
  const [dayEntries, setDayEntries] = useState([])
  const [summary, setSummary] = useState(null)
  const [version, setVersion] = useState(0) // bumped after a tick or a new habit here, so the cards, progress and charts reload

  useEffect(() => {
    loadHabitDashboard(today).then(setHabits)
    loadTodaySummary(new Date()).then(setSummary)
  }, [today, version])
  useEffect(() => {
    setShown(null)
    loadMoneyDashboard(year, month).then(setMoney)
  }, [year, month])

  const moveMonth = (step) => {
    const d = new Date(year, month - 1 + step, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth() + 1)
  }
  const openDay = async (day) => {
    setShown(day)
    setDayEntries(await loadDay(day))
  }

  return (
    <section>
      <div className="title-row">
        <h2>Today</h2>
        <QuickAdd show={show} onPage={onPage} />
      </div>
      <p className="subtitle">{now.toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p>
      {summary && (
        <div className="cards">
          <article className="card">
            <h3>
              Habits
              <span className="dot today-dot" data-ticked={summary.habits.week[6]?.ticked === true} data-today="true" aria-hidden="true" />
            </h3>
            <p className="figure">
              {summary.habits.ticked} / {summary.habits.total}
            </p>
            <p className="meta">ticked today</p>
            <div className="dots" role="img" aria-label={`Ticked on ${summary.habits.week.filter((d) => d.ticked).length} of the last 7 days`}>
              {summary.habits.week.map((d) => (
                <span key={d.day} className="dot-day">
                  <span className="dot" data-ticked={d.ticked} data-today={d.day === today} />
                  {new Date(`${d.day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short' })}
                </span>
              ))}
            </div>
          </article>
          <article className="card">
            <h3>Money</h3>
            {(summary.money.length > 0 ? summary.money : [{ currency, income: 0, expense: 0 }]).map((m) => (
              <p key={m.currency} className="figure-lines">
                <span>Income <Amount minor={m.income} currency={m.currency} /></span>
                <span>Expense <Amount minor={m.expense} currency={m.currency} /></span>
              </p>
            ))}
            <p className="meta">this month</p>
          </article>
          <article className="card">
            <h3>To-dos</h3>
            <p className="figure">{summary.todos}</p>
            <p className="meta">pending</p>
          </article>
          <article className="card">
            <h3>Notes</h3>
            <p className="figure">{summary.notes}</p>
            <p className="meta">saved</p>
          </article>
        </div>
      )}
      {summary && (
        <div className="today-grid">
          <DailyHabits habits={summary.habits} today={today} show={show} onChanged={() => setVersion((v) => v + 1)} />
          <MoneySnapshot money={summary.money} hasMoney={summary.hasMoney} currency={currency} onLog={() => onPage('money')} />
          <TodaysFocus focus={summary.focus} today={today} show={show} onChanged={() => setVersion((v) => v + 1)} />
          <QuickScratchpad show={show} onChanged={() => setVersion((v) => v + 1)} />
        </div>
      )}
      <ChartsSection today={today} onDay={openDay} version={version} />
      {shown && (
        <div className="card">
          <h3>Entries on {shown}</h3>
          {dayEntries.length === 0 && <p>{emptyDashboardMessage('day')}</p>}
          <ul>
            {dayEntries.map((e) => (
              <li key={e.id}>
                <span>
                  {e.kind} <Amount minor={e.amount_minor} currency={e.currency} /> {e.category}
                  {e.description && ` ${e.description}`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="card">
        <h3>Habit progress</h3>
        {habits && habits.habits.length === 0 && <p>{emptyDashboardMessage('habits')}</p>}
        {habits && habits.habits.length > 0 && (
          <>
            <p>Overall: {percentText(habits.overall.percent)}</p>
            <p>Daily average: {percentText(habits.dailyAverage)}</p>
            <ul>
              {habits.habits.map((h) => (
                <li key={h.id}>
                  {h.name}: {percentText(h.percent)}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
      <div className="card">
        <h3>Money by day</h3>
        <p className="month-switch">
          <button onClick={() => moveMonth(-1)}>Previous Month</button> {year}-{String(month).padStart(2, '0')}{' '}
          <button onClick={() => moveMonth(1)}>Next Month</button>
        </p>
        {money && money.daily.length === 0 && <p>{emptyDashboardMessage('month')}</p>}
        {money && money.daily.length > 0 && (
          <>
            <p>Month: {totalsText(money.totals)}</p>
            <ul>
              {money.daily.map((d) => (
                <li key={d.day}>
                  <span>
                    {d.day}: {totalsText(d.totals)}
                  </span>{' '}
                  <button onClick={() => openDay(d.day)}>Show Entries {d.day}</button>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </section>
  )
}
