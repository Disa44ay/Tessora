import { useEffect, useState } from 'preact/hooks'
import { ChartsSection } from '../components/ChartsSection.jsx'
import { loadDay, loadHabitDashboard, loadMoneyDashboard } from '../controllers/dashboard.js'
import { localDate } from '../lib/date.js'
import { emptyDashboardMessage, percentText } from '../lib/messages.js'
import { formatMoney } from '../lib/money.js'

const totalsText = (totals) =>
  totals.length === 0 ? 'no entries' : totals.map((t) => `Income: ${formatMoney(t.income, t.currency)}. Expense: ${formatMoney(t.expense, t.currency)}.`).join(' ')

function PeriodList({ title, rows }) {
  return (
    <>
      <h4>{title}</h4>
      <ul>
        {rows.map((p) => (
          <li key={p.key}>
            {p.key}: {percentText(p.percent)}
          </li>
        ))}
      </ul>
    </>
  )
}

// Read-only. Editing an entry stays on the Money screen.
export function DashboardPage() {
  const now = new Date()
  const today = localDate(now)
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [habits, setHabits] = useState(null)
  const [money, setMoney] = useState(null)
  const [shown, setShown] = useState(null)
  const [dayEntries, setDayEntries] = useState([])

  useEffect(() => {
    loadHabitDashboard(today).then(setHabits)
  }, [today])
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
      <h2>Dashboard</h2>
      <ChartsSection today={today} onDay={openDay} />
      {shown && (
        <>
          <h4>Entries on {shown}</h4>
          {dayEntries.length === 0 && <p>{emptyDashboardMessage('day')}</p>}
          <ul>
            {dayEntries.map((e) => (
              <li key={e.id}>
                {e.kind} {formatMoney(e.amount_minor, e.currency)} {e.category}
                {e.description && ` ${e.description}`}
              </li>
            ))}
          </ul>
        </>
      )}
      <h3>Habits</h3>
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
          <PeriodList title="Weekly" rows={habits.weeks} />
          <PeriodList title="Monthly" rows={habits.months} />
          <PeriodList title="Yearly" rows={habits.years} />
        </>
      )}
      <h3>Money</h3>
      <p>
        <button onClick={() => moveMonth(-1)}>Previous Month</button> {year}-{String(month).padStart(2, '0')}{' '}
        <button onClick={() => moveMonth(1)}>Next Month</button>
      </p>
      {money && money.daily.length === 0 && <p>{emptyDashboardMessage('month')}</p>}
      {money && money.daily.length > 0 && (
        <>
          <p>Month: {totalsText(money.totals)}</p>
          <h4>Weekly</h4>
          <ul>
            {money.weekly.map((w) => (
              <li key={w.start}>
                {w.start} to {w.end}: {totalsText(w.totals)}
              </li>
            ))}
          </ul>
          <h4>Spending by category</h4>
          <ul>
            {money.categories.map((c) => (
              <li key={`${c.currency}|${c.category}`}>
                {c.category}: {formatMoney(c.expense, c.currency)}
              </li>
            ))}
          </ul>
          <h4>Days</h4>
          <ul>
            {money.daily.map((d) => (
              <li key={d.day}>
                {d.day}: {totalsText(d.totals)} <button onClick={() => openDay(d.day)}>Show Entries {d.day}</button>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  )
}
