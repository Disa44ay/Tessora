// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/preact'
import { h } from 'preact'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { DailyHabits } from '../../src/components/DailyHabits.jsx'
import { QuickScratchpad } from '../../src/components/QuickScratchpad.jsx'
import { TodaysFocus } from '../../src/components/TodaysFocus.jsx'
import { localDate } from '../../src/lib/date.js'
import { setMeta } from '../../src/models/meta.js'
import { list } from '../../src/models/repo.js'
import { db } from '../../src/models/schema.js'
import { HabitsPage } from '../../src/pages/HabitsPage.jsx'
import { MoneyPage } from '../../src/pages/MoneyPage.jsx'
import { NotesPage } from '../../src/pages/NotesPage.jsx'
import { TasksPage } from '../../src/pages/TasksPage.jsx'

const show = () => {}
const onChanged = () => {}
const noHabits = { names: [], rows: [], week: [] }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setMeta('currency', 'USD')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

// [name, table, component, props, typed fields, button]
const FORMS = [
  ['Money', 'money', MoneyPage, { currency: 'USD', show }, { 'Amount (USD)': '5' }, 'Expense'],
  ['To-dos', 'tasks', TasksPage, { show }, { Task: 'Pay rent', 'Due Date': '2027-01-05', 'Due Time': '10:00' }, 'Add To-Do'],
  ['Notes', 'notes', NotesPage, { show }, { 'Body (required)': 'milk' }, 'Save Note'],
  ['Habits', 'habits', HabitsPage, { show }, { Habit: 'Read' }, 'Add Habit'],
  ["Today's Focus", 'tasks', TodaysFocus, { focus: [], show, onChanged }, { 'To-do': 'Call', Time: '10:00' }, 'Add To-Do'],
  ['Quick Scratchpad', 'notes', QuickScratchpad, { show, onChanged }, { 'Quick Scratchpad': 'idea' }, 'Save to Notes'],
  ['a starter chip', 'habits', DailyHabits, { habits: noHabits, today: '2026-12-30', show, onChanged }, {}, '+ 15m Walk'],
]

describe('two taps at the same instant', () => {
  it.each(FORMS)('%s saves once', async (_name, table, Page, props, fields, button) => {
    const { getByLabelText, getByRole } = render(h(Page, props))
    for (const [label, value] of Object.entries(fields)) fireEvent.input(getByLabelText(label), { target: { value } })
    const save = getByRole('button', { name: button })
    fireEvent.click(save)
    fireEvent.click(save)
    await waitFor(async () => expect(await db[table].count()).toBeGreaterThan(0))
    await new Promise((r) => setTimeout(r, 60)) // long enough for a second save to land
    expect(await db[table].count()).toBe(1)
  })
})

describe('a screen left open past midnight', () => {
  const dayOf = { money: (r) => localDate(new Date(r.occurred_at)), habits: (r) => r.start_date, tasks: (r) => localDate(new Date(r.due)) }
  it.each(FORMS.filter(([name]) => !['To-dos', 'Notes', 'Quick Scratchpad'].includes(name)))('%s saves under the new day', async (_name, table, Page, props, fields, button) => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 30, 23, 59) })
    const { getByLabelText, getByRole } = render(h(Page, props))
    await new Promise((r) => setTimeout(r, 30))
    vi.setSystemTime(new Date(2026, 11, 31, 0, 1))
    for (const [label, value] of Object.entries(fields)) fireEvent.input(getByLabelText(label), { target: { value } })
    fireEvent.click(getByRole('button', { name: button }))
    await waitFor(async () => expect((await list(table)).map(dayOf[table])).toEqual(['2026-12-31']))
  })
  it('Money shows the new month, so the entry it saved is in the list', async () => {
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(2026, 11, 31, 23, 59) })
    const { getByLabelText, getByRole, findByText } = render(h(MoneyPage, { currency: 'USD', show }))
    await findByText('December Ledger')
    vi.setSystemTime(new Date(2027, 0, 1, 0, 1))
    fireEvent.input(getByLabelText('Amount (USD)'), { target: { value: '5' } })
    fireEvent.click(getByRole('button', { name: 'Expense' }))
    await findByText('January Ledger')
    await findByText(/2027-01-01/)
  })
  it('Money stays on a month the user picked', async () => {
    const { getByLabelText, getByRole, findByText } = render(h(MoneyPage, { currency: 'USD', show }))
    fireEvent.click(getByRole('button', { name: 'Previous Month' }))
    const d = new Date()
    const title = new Date(d.getFullYear(), d.getMonth() - 1, 1).toLocaleDateString('en-US', { month: 'long' }) + ' Ledger'
    await findByText(title)
    fireEvent.input(getByLabelText('Amount (USD)'), { target: { value: '5' } })
    fireEvent.click(getByRole('button', { name: 'Expense' }))
    await waitFor(() => expect(getByLabelText('Amount (USD)').value).toBe(''))
    await findByText(title)
  })
  it('Money still saves under a day the user picked', async () => {
    const { getByLabelText, getByRole } = render(h(MoneyPage, { currency: 'USD', show }))
    fireEvent.input(getByLabelText('Date'), { target: { value: '2026-12-02' } })
    fireEvent.input(getByLabelText('Amount (USD)'), { target: { value: '5' } })
    fireEvent.click(getByRole('button', { name: 'Expense' }))
    await waitFor(async () => expect((await list('money')).map(dayOf.money)).toEqual(['2026-12-02']))
  })
})
