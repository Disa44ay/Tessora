import { useEffect, useState } from 'preact/hooks'
import { loadCharts } from '../controllers/dashboard.js'
import { barTapText, chartEmptyMessage, moneyBarTapText, sliceTapText } from '../lib/messages.js'
import { formatMoney } from '../lib/money.js'
import { Chart, useSeries } from './Chart.jsx'

const VIEWS = [
  ['daily', 'Daily'],
  ['weekly', 'Weekly'],
  ['monthly', 'Monthly'],
  ['yearly', 'Yearly'],
]

// Whole minor units only on the money axis, shown in the currency (core rule 5); a step that is not a whole unit is left blank.
// User, 2026-12-30: an amount stays on one line, so each one in a tap text gets the amount style.
const oneLine = (text, currency) =>
  text?.split(new RegExp(`(${currency} -?[\\d,.]*\\d)`)).map((part, i) => (i % 2 ? <span className="amount">{part}</span> : part))
const moneyTick = (currency) => (value) => (Number.isInteger(value) ? formatMoney(value, currency) : '')

// Daily and weekly show one month, monthly shows one year, yearly shows every year (user, 2026-12-13).
export function ChartsSection({ today, onDay, version = 0 }) {
  const now = new Date()
  const [view, setView] = useState('daily')
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState(null)
  const [picked, setPicked] = useState({})
  const [blue, orange] = useSeries()

  useEffect(() => {
    let current = true
    setPicked({})
    loadCharts(view, year, month, today).then((d) => current && setData(d))
    return () => {
      current = false
    }
  }, [view, year, month, today, version])

  const step = (n) => {
    if (view === 'monthly') return setYear(year + n)
    const d = new Date(year, month - 1 + n, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth() + 1)
  }
  const pick = (id, text, bar) => {
    setPicked((p) => ({ ...p, [id]: text }))
    if (view === 'daily' && bar) onDay(bar.key)
  }
  const period = view === 'monthly' ? String(year) : `${year}-${String(month).padStart(2, '0')}`
  const noHabitData = !data || data.habits.every((b) => b.percent === null)

  return (
    <div>
      <h3>Charts</h3>
      <p className="segmented">
        {VIEWS.map(([id, name]) => (
          <button key={id} aria-pressed={view === id} onClick={() => setView(id)}>
            {name}
          </button>
        ))}
      </p>
      {view !== 'yearly' && (
        <p>
          <button onClick={() => step(-1)}>Previous</button> {period} <button onClick={() => step(1)}>Next</button>
        </p>
      )}
      {data && (
        <>
          <h4>Habits</h4>
          {noHabitData ? (
            <p>{chartEmptyMessage('bars')}</p>
          ) : (
            <>
              <Chart
                type="bar"
                label="Habit percentage per bar"
                data={{ labels: data.habits.map((b) => b.label), datasets: [{ label: 'Habit %', data: data.habits.map((b) => b.percent), backgroundColor: blue, borderRadius: 4 }] }}
                options={{ scales: { y: { min: 0, max: 100 } }, plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => barTapText(data.habits[c.dataIndex]) } } } }}
                onPick={(i) => pick('habit', barTapText(data.habits[i]), data.habits[i])}
              />
              <p>{picked.habit}</p>
            </>
          )}
          {data.money.length === 0 && (
            <>
              <h4>Income and expense</h4>
              <p>{chartEmptyMessage('money')}</p>
            </>
          )}
          {data.money.map(({ currency, bars }) => (
            <div key={currency}>
              <h4>Income and expense ({currency})</h4>
              <Chart
                type="bar"
                label={`Income and expense in ${currency} per bar`}
                data={{
                  labels: bars.map((b) => b.label),
                  datasets: [
                    { label: `Income (${currency})`, data: bars.map((b) => b.income), backgroundColor: blue, borderRadius: 4 },
                    { label: `Expense (${currency})`, data: bars.map((b) => b.expense), backgroundColor: orange, borderRadius: 4 },
                  ],
                }}
                options={{
                  interaction: { mode: 'index', intersect: false },
                  scales: { y: { beginAtZero: true, ticks: { precision: 0, callback: moneyTick(currency) } } },
                  plugins: { tooltip: { callbacks: { label: (c) => `${c.dataset.label}: ${formatMoney(c.parsed.y, currency)}` } } },
                }}
                onPick={(i) => pick(`money-${currency}`, moneyBarTapText(bars[i], currency), bars[i])}
              />
              <p>{oneLine(picked[`money-${currency}`], currency)}</p>
            </div>
          ))}
          {data.pies.length === 0 && (
            <>
              <h4>Spending by category</h4>
              <p>{chartEmptyMessage('pie')}</p>
            </>
          )}
          {data.pies.map(({ currency, slices }) => (
            <div key={currency}>
              <h4>Spending by category ({currency})</h4>
              <Chart
                type="bar"
                label={`Spending by category in ${currency}`}
                data={{ labels: slices.map((s) => s.category), datasets: [{ label: `Expense (${currency})`, data: slices.map((s) => s.expense), backgroundColor: blue, borderRadius: 4 }] }}
                options={{
                  indexAxis: 'y',
                  scales: { x: { beginAtZero: true, ticks: { precision: 0, callback: moneyTick(currency) } } },
                  plugins: { legend: { display: false }, tooltip: { callbacks: { label: (c) => sliceTapText(slices[c.dataIndex], currency) } } },
                }}
                onPick={(i) => pick(`pie-${currency}`, sliceTapText(slices[i], currency))}
              />
              <p>{oneLine(picked[`pie-${currency}`], currency)}</p>
            </div>
          ))}
        </>
      )}
    </div>
  )
}
