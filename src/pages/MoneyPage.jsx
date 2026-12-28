import { useEffect, useState } from 'preact/hooks'
import { EditDialog } from '../components/EditDialog.jsx'
import { useUnsavedGuard } from '../components/useUnsavedGuard.js'
import { addCategory, addEntry, deleteEntry, editEntry, loadMoney } from '../controllers/money.js'
import { DEFAULT_CATEGORY, categoriesFor } from '../lib/categories.js'
import { localDate } from '../lib/date.js'
import { categoryMessage, DELETE_CANCELLED, moneyMessage } from '../lib/messages.js'
import { formatMoney, typedAmount } from '../lib/money.js'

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

export function MoneyPage({ currency, show }) {
  const now = new Date()
  const [year, setYear] = useState(now.getFullYear())
  const [month, setMonth] = useState(now.getMonth() + 1)
  const [data, setData] = useState({ entries: [], totals: [], custom: [] })
  const [amount, setAmount] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState(DEFAULT_CATEGORY)
  const [day, setDay] = useState(localDate(now))
  const [newName, setNewName] = useState('')
  const [newKind, setNewKind] = useState('expense')
  const [editing, setEditing] = useState(null)
  // The date and category begin filled in (today, the default), so only typed text counts.
  useUnsavedGuard('money-add', Boolean(amount || description))
  useUnsavedGuard('money-category', Boolean(newName))

  const refresh = () => loadMoney(year, month).then(setData)
  useEffect(() => {
    refresh()
  }, [year, month])

  function moveMonth(step) {
    const d = new Date(year, month - 1 + step, 1)
    setYear(d.getFullYear())
    setMonth(d.getMonth() + 1)
  }

  // One tap on Income or Expense saves (D14).
  async function save(kind) {
    const result = await addEntry({ kind, amount, description, category, day })
    show(moneyMessage(result, 'add', currency, kind))
    if (result.status !== 'saved') return
    setAmount('')
    setDescription('')
    setCategory(DEFAULT_CATEGORY)
    refresh()
  }

  async function saveCategory(event) {
    event.preventDefault()
    const result = await addCategory({ name: newName, kind: newKind })
    show(categoryMessage(result))
    if (result.status !== 'saved') return
    setNewName('')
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
      <h2>Money</h2>
      <div className="split">
      <div>
      <form onSubmit={(e) => e.preventDefault()}>
        <label>
          Amount ({currency}) <input inputMode="decimal" value={amount} onInput={(e) => setAmount(e.target.value)} />
        </label>
        <label>
          Description <input value={description} onInput={(e) => setDescription(e.target.value)} />
        </label>
        <label>
          Category{' '}
          <select aria-label="Category" value={category} onChange={(e) => setCategory(e.target.value)}>
            {allNames(data.custom).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          Date <input type="date" value={day} onInput={(e) => setDay(e.target.value)} />
        </label>
        <button type="button" className="prominent" onClick={() => save('income')}>
          Income
        </button>
        <button type="button" className="prominent" onClick={() => save('expense')}>
          Expense
        </button>
      </form>
      <form onSubmit={saveCategory}>
        <label>
          New category <input value={newName} onInput={(e) => setNewName(e.target.value)} />
        </label>
        <select aria-label="Category type" value={newKind} onChange={(e) => setNewKind(e.target.value)}>
          <option value="expense">Expense</option>
          <option value="income">Income</option>
        </select>
        <button type="submit">Add Category</button>
      </form>
      </div>
      <div>
      <p className="month-switch">
        <button onClick={() => moveMonth(-1)}>Previous Month</button> {year}-{String(month).padStart(2, '0')}{' '}
        <button onClick={() => moveMonth(1)}>Next Month</button>
      </p>
      {data.totals.map((t) => (
        <p key={t.currency}>
          Income: {formatMoney(t.income, t.currency)}. Expense: {formatMoney(t.expense, t.currency)}.
        </p>
      ))}
      <ul>
        {data.entries.map((entry) => (
          <li key={entry.id}>
            {localDate(new Date(entry.occurred_at))} {entry.kind} {formatMoney(entry.amount_minor, entry.currency)} {entry.category}
            {entry.description && ` ${entry.description}`} <button onClick={() => setEditing(entry)}>Edit</button>{' '}
            <button className="danger" onClick={() => remove(entry)}>Delete</button>
          </li>
        ))}
      </ul>
      </div>
      </div>
      {editing && (
        <EditDialog title="Edit entry" show={show} onClose={() => setEditing(null)}>
          {(close) => <EditForm key={editing.id} entry={editing} custom={data.custom} onSave={(fields) => saveEdit(editing, fields)} onCancel={close} />}
        </EditDialog>
      )}
    </section>
  )
}
