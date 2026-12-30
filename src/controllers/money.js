import { BUILT_IN, DEFAULT_CATEGORY, categoriesFor, categoryProblem } from '../lib/categories.js'
import { localDate } from '../lib/date.js'
import { parseAmount } from '../lib/money.js'
import { categoryTotals } from '../lib/money-stats.js'
import { isDay } from '../lib/validate.js'
import { getMeta } from '../models/meta.js'
import { add, list, softDelete, update } from '../models/repo.js'

// Money screens call these (ROADMAP Task 5). A rejected case returns { status: 'rejected', reason } with a stable reason;
// the screen turns the reason into a message (D42). Amount reasons come from parseAmount (D30, D32).
const rejected = (reason) => ({ status: 'rejected', reason })
const isGone = (e) => e.message === 'This entry no longer exists.'

// The chosen day is stored as 12:00 local time, so the local day is the same on any device.
const noon = (day) => {
  const [y, m, d] = day.split('-').map(Number)
  return new Date(y, m - 1, d, 12).toISOString()
}

// Parses an amount; returns { minor, notes } or a rejection.
function amountOf(text, currency) {
  try {
    return parseAmount(String(text ?? ''), currency)
  } catch (e) {
    if (!e.reason) throw e
    return rejected(e.reason)
  }
}

export async function addEntry({ kind, amount, description = '', category = DEFAULT_CATEGORY, day }) {
  if (!BUILT_IN[kind]) return rejected('bad_kind')
  const currency = await getMeta('currency')
  if (!currency) return rejected('no_currency')
  const parsed = amountOf(amount, currency)
  if (parsed.status) return parsed
  if (!categoriesFor(kind, await list('categories')).includes(category)) return rejected('unknown_category')
  if (!isDay(day)) return rejected('bad_date')
  const entry = await add('money', { kind, amount_minor: parsed.minor, currency, description, category, occurred_at: noon(day) })
  return { status: 'saved', entry, notes: parsed.notes }
}

// Amount, description, category and day can change. Kind and currency stay as saved.
export async function editEntry(id, { amount, description, category, day }) {
  const entry = (await list('money')).find((m) => m.id === id)
  if (!entry) return rejected('no_entry')
  const patch = {}
  let notes = []
  if (amount !== undefined) {
    const parsed = amountOf(amount, entry.currency)
    if (parsed.status) return parsed
    patch.amount_minor = parsed.minor
    notes = parsed.notes
  }
  if (category !== undefined) {
    if (!categoriesFor(entry.kind, await list('categories')).includes(category)) return rejected('unknown_category')
    patch.category = category
  }
  if (day !== undefined) {
    if (!isDay(day)) return rejected('bad_date')
    patch.occurred_at = noon(day)
  }
  if (description !== undefined) patch.description = description
  try {
    return { status: 'saved', entry: await update('money', id, patch), notes }
  } catch (e) {
    if (isGone(e)) return rejected('no_entry')
    throw e
  }
}

// The screen asks "Confirm delete?" first (core rule 4).
export async function deleteEntry(id) {
  try {
    await softDelete('money', id)
    return { status: 'deleted' }
  } catch (e) {
    if (isGone(e)) return rejected('no_entry')
    throw e
  }
}

export async function addCategory({ name, kind }) {
  const reason = categoryProblem(name, kind, await list('categories'))
  if (reason) return rejected(reason)
  return { status: 'saved', category: await add('categories', { name, kind }) }
}

// The month's entries newest first, income and expense totals per currency (no net figure, D38), spending by category, and the custom categories.
export async function loadMoney(year, month) {
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  const entries = (await list('money', (m) => localDate(new Date(m.occurred_at)).startsWith(prefix))).sort((a, b) =>
    a.occurred_at !== b.occurred_at ? (a.occurred_at < b.occurred_at ? 1 : -1) : a.created_at < b.created_at ? 1 : -1,
  )
  const byCurrency = new Map()
  for (const e of entries) {
    const t = byCurrency.get(e.currency) ?? { currency: e.currency, income: 0, expense: 0 }
    t[e.kind] += e.amount_minor
    byCurrency.set(e.currency, t)
  }
  const totals = [...byCurrency.values()].sort((a, b) => (a.currency < b.currency ? -1 : 1))
  return { year, month, entries, totals, categories: categoryTotals(entries, `${prefix}-01`, `${prefix}-31`), custom: await list('categories') }
}
