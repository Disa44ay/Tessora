import { useEffect, useState } from 'preact/hooks'
import { Amount } from '../components/Amount.jsx'
import { EditDialog } from '../components/EditDialog.jsx'
import { MoneyArt } from '../components/MoneyArt.jsx'
import { MonthNav } from '../components/MonthNav.jsx'
import { useOneAtATime } from '../components/useOneAtATime.js'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addCategory, addEntry, deleteEntry, editEntry, loadMoney } from '../controllers/money.js'
import { DEFAULT_CATEGORY, categoriesFor } from '../lib/categories.js'
import { localDate, monthTitle } from '../lib/date.js'
import { categoryMessage, DELETE_CANCELLED, entriesText, moneyMessage, moneyStatusText, NO_TRANSACTIONS } from '../lib/messages.js'
import { typedAmount } from '../lib/money.js'
import { baselineRows } from '../lib/money-bars.js'

// Every name a user can pick on the add form, once: the buttons decide Income or Expense.
const allNames = (custom) => [...new Set([...categoriesFor('expense', custom), ...categoriesFor('income', custom)])]

function EditForm({ entry, custom, onSave, onCancel }) {
  const [amount, setAmount] = useState(typedAmount(entry.amount_minor, entry.currency))
  const [description, setDescription] = useState(entry.description)
  const [category, setCategory] = useState(entry.category)
  const [day, setDay] = useState(localDate(new Date(entry.occurred_at)))
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ amount, description, category, day })
      }}
    >
      <label>
        Amount ({entry.currency}) <input inputMode="decimal" value={amount} onInput={(e) => setAmount(e.target.value)} />
      </label>
      <label>
        Description <input value={description} onInput={(e) => setDescription(e.target.value)} />
      </label>
      <label>
        Category{' '}
        <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
          {categoriesFor(entry.kind, custom).map((name) => (
            <option key={name}>{name}</option>
          ))}
        </select>
      </label>
      <label>
        Date <input type="date" value={day} onInput={(e) => setDay(e.target.value)} />
      </label>
      <button type="submit">Save Changes</button> <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}

// The box behind the Custom button (user, 2026-12-30).
function CategoryForm({ onSave, onCancel }) {
  const [name, setName] = useState('')
  const [kind, setKind] = useState('expense')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        onSave({ name, kind })
      }}
    >
      <label>
        New category <input value={name} onInput={(e) => setName(e.target.value)} />
      </label>
      <select aria-label="Category type" value={kind} onChange={(e) => setKind(e.target.value)}>
        <option value="expense">Expense</option>
        <option value="income">Income</option>
      </select>
      <button type="submit">Add Category</button> <button type="button" onClick={onCancel}>Cancel</button>
    </form>
  )
}

const KINDS = { income: 'Income', expense: 'Expense' }

export function MoneyPage({ currency, show, onStatus = () => {} }) {
  const now = new Date()
  const [picked, setPicked] = useState(null) // the month chosen with the arrows; null is the current one, so a screen left open past midnight moves on
  const shown = () => picked ?? new Date()
  const year = shown().getFullYear()
  const month = shown().getMonth() + 1
  const [data, setData] = useState(null) // null until the first read, so no zero shows before the real figures
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(DEFAULT_CATEGORY)
  const [day, setDay] = useState(null) // null is today, read when it is shown and saved, so a screen left open past midnight stays right
  const [addingCategory, setAddingCategory] = useState(false)
  const [editing, setEditing] = useState(null)
  const once = useOneAtATime()
  // The date and category begin filled in (today, the default), so only typed text counts.
  useUnsavedGuard('money-add', Boolean(amount || description))
  // The title and figures come from the month that was read, so they never disagree while the next one loads.
  const title = data && monthTitle(data.year, data.month)
  // One pair of cards and one set of bars per currency (D38); an empty month shows zeros in the settings currency.
  const totals = data?.totals.length > 0 ? data.totals : [{ currency, income: 0, expense: 0 }]

  const refresh = () => loadMoney(shown().getFullYear(), shown().getMonth() + 1).then(setData)
  useEffect(() => {
    refresh()
  }, [year, month])

  useEffect(() => {
    onStatus(moneyStatusText(currency))
    return () => onStatus('')
  }, [currency])

  function moveMonth(step) {
    setPicked(new Date(year, month - 1 + step, 1))
  }

  // One tap on Income or Expense saves (D14).
  async function save(kind) {
    const result = await addEntry({ kind, amount, description, category, day: day ?? localDate(new Date()) })
    show(moneyMessage(result, 'add', currency, kind))
    if (result.status !== 'saved') return
    setAmount('')
    setDescription('')
    setCategory(DEFAULT_CATEGORY)
    refresh()
  }

  async function saveCategory(fields) {
    const result = await addCategory(fields)
    show(categoryMessage(result))
    if (result.status !== 'saved') return
    setAddingCategory(false)
    refresh()
  }

  async function saveEdit(entry, fields) {
    const result = await editEntry(entry.id, fields)
    show(moneyMessage(result, 'edit', entry.currency, entry.kind))
    if (result.status === 'saved') setEditing(null)
    refresh()
  }

  async function remove(entry) {
    if (!confirm('Confirm delete?')) return show(DELETE_CANCELLED)
    show(moneyMessage(await deleteEntry(entry.id), 'delete'))
    refresh()
  }

  return (
    <section>
      <div className="title-row money-title">
        <h2>Money</h2>
        <MonthNav title={title} onMove={moveMonth} />
      </div>
      <div className="split">
        <form onSubmit={(e) => e.preventDefault()}>
          <h3>Quick Entry</h3>
          <label>
            Amount ({currency}) <input inputMode="decimal" placeholder="0.00" value={amount} onInput={(e) => setAmount(e.target.value)} />
          </label>
          <label>
            Description <input placeholder="Optional note" value={description} onInput={(e) => setDescription(e.target.value)} />
          </label>
          <div className="category-field">
            <label for="money-category">Category</label>
            <button type="button" onClick={() => setAddingCategory(true)}>
              Custom
            </button>
            <select id="money-category" value={category} onChange={(e) => setCategory(e.target.value)}>
              {allNames(data?.custom ?? []).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </div>
          <label>
            Date <input type="date" value={day ?? localDate(now)} onInput={(e) => setDay(e.target.value)} />
          </label>
          <div className="entry-buttons">
            <button type="button" className="prominent" onClick={() => once(save)('expense')}>
              Expense
            </button>
            <button type="button" onClick={() => once(save)('income')}>
              Income
            </button>
          </div>
        </form>
        {data && (
          <div className="stack">
            {totals.map((t) => (
              <div key={t.currency} className="money-totals">
                {['income', 'expense'].map((kind) => (
                  <article key={kind} className="card">
                    <h3>
                      <span>{KINDS[kind]}</span>
                      <span className="only-wide"> ({t.currency})</span>
                    </h3>
                    <p className="figure">
                      <Amount minor={t[kind]} currency={t.currency} />
                    </p>
                    <p className="meta only-wide">{entriesText(data.entries.filter((e) => e.kind === kind && e.currency === t.currency).length)}</p>
                  </article>
                ))}
              </div>
            ))}
            {totals.map((t) => (
              <div key={t.currency} className="card baseline">
                <h3>Category Baseline · {t.currency}</h3>
                {baselineRows(data.categories, t.currency).map((row) => (
                  <p key={row.category} className="baseline-row">
                    <span>
                      {row.category} · <Amount minor={row.expense} currency={t.currency} />
                    </span>
                    <span className="bar" aria-hidden="true">
                      <span className="bar-fill bar-expense" style={{ width: `${row.percent}%` }} />
                    </span>
                  </p>
                ))}
              </div>
            ))}
            <div className="card list-card ledger">
              <h3>{title.split(' ')[0]} Ledger</h3>
              {data.entries.length === 0 && (
                <div className="list-empty">
                  <MoneyArt />
                  <p>{NO_TRANSACTIONS}</p>
                </div>
              )}
              <ul>
                {data.entries.map((entry) => (
                  <li key={entry.id}>
                    <span className="ledger-what">{[localDate(new Date(entry.occurred_at)), entry.category, entry.description].filter(Boolean).join(' · ')}</span>{' '}
                    <span className="ledger-kind">{KINDS[entry.kind]}</span> <Amount minor={entry.amount_minor} currency={entry.currency} />{' '}
                    <span className="row-actions">
                      <button onClick={() => setEditing(entry)}>Edit</button>{' '}
                      <button className="danger" onClick={() => remove(entry)}>Delete</button>
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
      </div>
      {addingCategory && (
        <EditDialog title="New category" show={show} onClose={() => setAddingCategory(false)}>
          {(close) => <CategoryForm onSave={once(saveCategory)} onCancel={close} />}
        </EditDialog>
      )}
      {editing && (
        <EditDialog title="Edit entry" show={show} onClose={() => setEditing(null)}>
          {(close) => <EditForm key={editing.id} entry={editing} custom={data.custom} onSave={(fields) => saveEdit(editing, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
