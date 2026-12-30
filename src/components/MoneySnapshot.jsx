import { barPercents } from '../lib/money-bars.js'
import { Amount } from './Amount.jsx'

// D80, mockup 02: this month's Income and Expense per currency, as text and two bars (never added across currencies, D38; no balance, net or savings, D60).
// User, 2026-12-27: no period label on the card. With no money entry at all it offers the button; with entries but none this month it shows zero in the settings currency.
export function MoneySnapshot({ money, hasMoney, currency, onLog }) {
  const rows = money.length > 0 ? money : [{ currency, income: 0, expense: 0 }]
  return (
    <article className="card money-card">
      <h3>Money Snapshot</h3>
      {!hasMoney && (
        <button onClick={onLog}>Log First Transaction</button>
      )}
      {hasMoney &&
        rows.map((m) => {
          const bars = barPercents(m)
          return (
            <div key={m.currency} className="money-rows">
              <p className="money-line">
                <span>Income <Amount minor={m.income} currency={m.currency} /></span>
                <span className="bar" aria-hidden="true">
                  <span className="bar-fill bar-income" style={{ width: `${bars.income}%` }} />
                </span>
              </p>
              <p className="money-line">
                <span>Expense <Amount minor={m.expense} currency={m.currency} /></span>
                <span className="bar" aria-hidden="true">
                  <span className="bar-fill bar-expense" style={{ width: `${bars.expense}%` }} />
                </span>
              </p>
            </div>
          )
        })}
    </article>
  )
}
