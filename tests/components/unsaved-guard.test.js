// @vitest-environment jsdom
// The update banner waits while a form holds typed text (Task 1 rule, D82 answer 9). This checks every form
// that takes typed input registers with the tracker only while it differs from its starting values, and lets go
// after a save, a cancel and when the screen is left. The tracker is read directly: UpdateNotice needs the PWA module.
import 'fake-indexeddb/auto'
import { cleanup, fireEvent, render, waitFor, within } from '@testing-library/preact'
import { h } from 'preact'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { QuickScratchpad } from '../../src/components/QuickScratchpad.jsx'
import { TodaysFocus } from '../../src/components/TodaysFocus.jsx'
import { addHabit } from '../../src/controllers/habits.js'
import { addNote, loadNotes } from '../../src/controllers/notes.js'
import { addTask } from '../../src/controllers/tasks.js'
import { unsaved } from '../../src/lib/unsaved.js'
import { setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'
import { HabitsPage } from '../../src/pages/HabitsPage.jsx'
import { MoneyPage } from '../../src/pages/MoneyPage.jsx'
import { NotesPage } from '../../src/pages/NotesPage.jsx'
import { TasksPage } from '../../src/pages/TasksPage.jsx'

const show = vi.fn()
const type = (el, value) => fireEvent.input(el, { target: { value } })
const clean = () => expect(unsaved.canReload()).toBe(true)
const busy = () => expect(unsaved.canReload()).toBe(false)

beforeAll(() => {
  // jsdom has no modal <dialog>; the app only needs it to open and close.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute('open', '')
  }
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute('open')
  }
})

beforeEach(async () => {
  show.mockClear()
  await Promise.all(db.tables.map((t) => t.clear()))
  await setMeta('currency', 'USD')
  vi.stubGlobal('confirm', () => true)
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('To-dos add form', () => {
  const open = () => render(h(TasksPage, { show }))
  it('opens clean, marks while a field has text, and lets go when the text is cleared', () => {
    const { getByLabelText } = open()
    clean()
    type(getByLabelText('Task'), 'Pay rent')
    busy()
    type(getByLabelText('Task'), '')
    clean()
  })
  it('lets go after a save and keeps hold after a rejected save', async () => {
    const { getByLabelText, getByText } = open()
    type(getByLabelText('Task'), 'Pay rent')
    fireEvent.click(getByText('Add To-Do')) // no date or time: rejected
    await waitFor(() => expect(show).toHaveBeenCalled()) // the user is told before trying again
    busy()
    type(getByLabelText('Due Date'), '2026-12-30')
    type(getByLabelText('Due Time'), '09:00')
    fireEvent.click(getByText('Add To-Do'))
    await waitFor(clean)
  })
  it('lets go when the screen is left', async () => {
    const { getByLabelText, unmount } = open()
    type(getByLabelText('Task'), 'Pay rent')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

describe('Notes add form', () => {
  const open = () => render(h(NotesPage, { show }))
  it('opens clean and marks while the title or the note has text; the search box does not mark', () => {
    const { getByLabelText } = open()
    clean()
    type(getByLabelText('Search notes'), 'rent')
    clean()
    type(getByLabelText('Title (optional)'), 'Idea')
    busy()
    type(getByLabelText('Title (optional)'), '')
    clean()
    type(getByLabelText('Body (required)'), 'text')
    busy()
  })
  it('lets go after a save and keeps hold after a rejected save', async () => {
    const { getByLabelText, getByText } = open()
    type(getByLabelText('Title (optional)'), 'Idea')
    fireEvent.click(getByText('Save Note')) // no body: rejected
    await waitFor(() => expect(show).toHaveBeenCalled()) // the user is told before trying again
    busy()
    type(getByLabelText('Body (required)'), 'A thought')
    fireEvent.click(getByText('Save Note'))
    await waitFor(clean)
  })
  it('lets go when the screen is left', async () => {
    const { getByLabelText, unmount } = open()
    type(getByLabelText('Body (required)'), 'text')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

describe('Money add form', () => {
  const open = () => render(h(MoneyPage, { currency: 'USD', show }))
  it('opens clean even though the date and category start filled in', () => {
    open()
    clean()
  })
  it('marks while the amount, the description or the new category name has text', () => {
    const { getByLabelText, getByRole } = open()
    type(getByLabelText('Amount (USD)'), '5')
    busy()
    type(getByLabelText('Amount (USD)'), '')
    clean()
    type(getByLabelText('Description'), 'Lunch')
    busy()
    type(getByLabelText('Description'), '')
    clean()
    fireEvent.click(getByRole('button', { name: 'Custom' })) // user, 2026-12-30: the form is in a small box
    clean()
    type(getByLabelText('New category', { selector: 'input' }), 'Pets')
    busy()
  })
  it('lets go after a save and keeps hold after a rejected save', async () => {
    const { getByLabelText, getByRole } = open()
    type(getByLabelText('Description'), 'Lunch')
    fireEvent.click(getByRole('button', { name: 'Expense' })) // no amount: rejected
    await waitFor(() => expect(show).toHaveBeenCalled()) // the user is told before trying again
    busy()
    type(getByLabelText('Amount (USD)'), '5')
    fireEvent.click(getByRole('button', { name: 'Expense' }))
    await waitFor(() => expect(getByLabelText('Amount (USD)').value).toBe(''))
    await waitFor(clean) // the hold is released just after the form empties
  })
  it('lets go when the screen is left', async () => {
    const { getByLabelText, unmount } = open()
    type(getByLabelText('Amount (USD)'), '5')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

describe('Habits add form', () => {
  const open = () => render(h(HabitsPage, { show }))
  it('opens clean even though the start date is today, and marks only while the name has text', () => {
    const { getByLabelText } = open()
    clean()
    type(getByLabelText('Habit'), 'Walk')
    busy()
    type(getByLabelText('Habit'), '')
    clean()
  })
  it('lets go after a save and keeps hold after a rejected save', async () => {
    const { getByLabelText, getByText } = open()
    type(getByLabelText('Habit'), '   ')
    fireEvent.click(getByText('Add Habit')) // blank name: rejected
    await waitFor(() => expect(show).toHaveBeenCalled()) // the user is told before trying again
    busy()
    type(getByLabelText('Habit'), 'Walk')
    fireEvent.click(getByText('Add Habit'))
    await waitFor(clean)
  })
  it('lets go when the screen is left', async () => {
    const { getByLabelText, unmount } = open()
    type(getByLabelText('Habit'), 'Walk')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

describe('Edit box (all four screens share it)', () => {
  // Each case seeds one saved item, opens its Edit box and edits the first field.
  const cases = [
    ['To-dos', () => addTask({ title: 'Pay rent', day: '2026-12-30', time: '09:00' }), TasksPage, 'Task'],
    ['Notes', () => addNote({ title: 'Idea', body: 'A thought' }), NotesPage, 'Title (optional)'],
    ['Habits', () => addHabit({ name: 'Walk', start_date: '2026-12-01' }), HabitsPage, 'Habit'],
  ]
  it.each(cases)('%s: opening untouched is clean, typing marks, Cancel and Save let go', async (name, seed, Page, label) => {
    await seed()
    const { findByText, container } = render(h(Page, { show, currency: 'USD' }))
    fireEvent.click(await findByText('Edit'))
    const box = within(container.querySelector('dialog'))
    clean()
    type(box.getByLabelText(label), 'changed')
    busy()
    fireEvent.click(box.getByText('Cancel')) // the stubbed confirm says yes: discard
    await waitFor(() => expect(container.querySelector('dialog')).toBeNull())
    await waitFor(clean) // the cleanup runs just after the box leaves the page
    fireEvent.click(await findByText('Edit'))
    type(within(container.querySelector('dialog')).getByLabelText(label), 'Changed again')
    busy()
    fireEvent.click(within(container.querySelector('dialog')).getByText('Save Changes'))
    await waitFor(() => expect(container.querySelector('dialog')).toBeNull())
    await waitFor(clean) // the cleanup runs just after the box leaves the page
  })
  it('Money: opening untouched is clean, typing marks, Cancel lets go', async () => {
    const { getByLabelText, getByRole, findByText, container } = render(h(MoneyPage, { currency: 'USD', show }))
    type(getByLabelText('Amount (USD)'), '5')
    fireEvent.click(getByRole('button', { name: 'Expense' }))
    await waitFor(() => expect(getByLabelText('Amount (USD)').value).toBe(''))
    fireEvent.click(await findByText('Edit'))
    const box = within(container.querySelector('dialog'))
    await waitFor(clean) // the hold is released just after the form empties
    type(box.getByLabelText('Description'), 'changed')
    busy()
    fireEvent.click(box.getByText('Cancel'))
    await waitFor(() => expect(container.querySelector('dialog')).toBeNull())
    await waitFor(clean) // the cleanup runs just after the box leaves the page
  })
  it('lets go when the screen is left with an Edit box open and changed', async () => {
    await addNote({ title: 'Idea', body: 'A thought' })
    const { findByText, container, unmount } = render(h(NotesPage, { show }))
    fireEvent.click(await findByText('Edit'))
    type(within(container.querySelector('dialog')).getByLabelText('Title (optional)'), 'changed')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

describe("Today's Focus", () => {
  const open = () => render(h(TodaysFocus, { focus: [], show, onChanged: () => {} }))
  it('opens clean, marks while the to-do or the time has text, lets go after a save and when the screen is left', async () => {
    const { getByLabelText, getByText, unmount } = open()
    clean()
    type(getByLabelText('Time'), '09:00')
    busy()
    type(getByLabelText('To-do'), 'Call bank')
    fireEvent.click(getByText('Add To-Do'))
    await waitFor(clean)
    type(getByLabelText('To-do'), 'Another')
    busy()
    unmount()
    await waitFor(clean) // the cleanup runs after the unmount call returns
  })
})

// D80, D82: the Quick Scratchpad on Today saves the text as a note with no title, and its draft is dropped when Today is left.
describe('Quick Scratchpad', () => {
  const open = (show = () => {}, onChanged = () => {}) => render(h(QuickScratchpad, { show, onChanged }))
  it('opens clean and marks while it has text', () => {
    const { getByLabelText } = open()
    clean()
    type(getByLabelText('Quick Scratchpad'), 'An idea')
    busy()
    type(getByLabelText('Quick Scratchpad'), '')
    clean()
  })
  it('keeps hold after an empty save and lets go after a good save, which stores a note with no title', async () => {
    const shown = []
    const changed = vi.fn()
    const { getByLabelText, getByText } = open((m) => shown.push(m), changed)
    type(getByLabelText('Quick Scratchpad'), '   ')
    fireEvent.click(getByText('Save to Notes'))
    await waitFor(() => expect(shown).toEqual(['Enter text for the note.']))
    busy()
    expect(changed).not.toHaveBeenCalled()
    type(getByLabelText('Quick Scratchpad'), 'An idea')
    fireEvent.click(getByText('Save to Notes'))
    await waitFor(() => expect(shown).toEqual(['Enter text for the note.', 'Note saved.']))
    await waitFor(clean)
    expect(getByLabelText('Quick Scratchpad').value).toBe('')
    expect(changed).toHaveBeenCalledTimes(1)
    expect((await loadNotes('')).map((n) => [n.title, n.body])).toEqual([['', 'An idea']])
  })
  it('lets go when Today is left', async () => {
    const { getByLabelText, unmount } = open()
    type(getByLabelText('Quick Scratchpad'), 'An idea')
    busy()
    unmount()
    await waitFor(clean)
  })
})
