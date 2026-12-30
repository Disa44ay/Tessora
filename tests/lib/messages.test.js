import { describe, expect, it } from 'vitest'
import { notesCountText, TASKS_EMPTY, taskCountsText, tasksStatusText, checkinsText, entriesText, moneyStatusText, habitsStatusText, FOLDER_PROMPT_HINT, recoveredText, datesText, joinedText, barTapText, categoryMessage, chartEmptyMessage, emptyDashboardMessage, NO_HABITS_THIS_MONTH, sliceTapText, emptyNotesMessage, habitMessage, moneyMessage, moneyBarTapText, noteMessage, percentText, reminderMessage, settingsMessage, storageLine, taskMessage, tickMessage, usageLine } from '../../src/lib/messages.js'

// D42: every accepted and rejected case has its own message. The wording is proposed and waits for the user's approval.
describe('habitMessage', () => {
  const cases = [
    [{ status: 'saved' }, 'add', 'Habit saved.'],
    [{ status: 'saved' }, 'edit', 'Habit updated.'],
    [{ status: 'deleted' }, 'delete', 'Habit deleted.'],
    [{ status: 'rejected', reason: 'blank_name' }, 'add', 'Enter a name for the habit.'],
    [{ status: 'rejected', reason: 'name_taken' }, 'add', 'You already have a habit with that name.'],
    [{ status: 'rejected', reason: 'no_start_date' }, 'add', 'Choose a start date for the habit.'],
    [{ status: 'rejected', reason: 'bad_start_date' }, 'add', 'Choose a valid date.'],
    [{ status: 'rejected', reason: 'no_habit' }, 'edit', 'That habit no longer exists.'],
  ]
  it.each(cases)('%j (%s) says %j', (result, verb, text) => {
    expect(habitMessage(result, verb)).toBe(text)
  })
  it('gives every case a different message', () => {
    const texts = cases.map(([result, verb]) => habitMessage(result, verb))
    expect(new Set(texts).size).toBe(texts.length)
  })
})

describe('tickMessage', () => {
  it.each([
    [{ status: 'saved' }, '2026-12-03', true, 'Ticked 2026-12-03.'],
    [{ status: 'saved' }, '2026-12-03', false, 'Unticked 2026-12-03.'],
    [{ status: 'rejected', reason: 'future_day' }, '2026-12-11', true, 'You cannot tick a day that has not come yet.'],
    [{ status: 'rejected', reason: 'outside_dates' }, '2026-12-01', true, 'That day is outside this habit’s dates.'],
    [{ status: 'rejected', reason: 'no_habit' }, '2026-12-01', true, 'That habit no longer exists.'],
  ])('%j says %j', (result, day, done, text) => {
    expect(tickMessage(result, day, done)).toBe(text)
  })
})

describe('settingsMessage', () => {
  it.each([
    [{ status: 'saved', country: 'Bangladesh', currency: 'BDT' }, 'Country set to Bangladesh. New entries use BDT.'],
    [{ status: 'unchanged', country: 'Bangladesh', currency: 'BDT' }, 'The country is already Bangladesh.'],
    [{ status: 'rejected', reason: 'unknown_country' }, 'Choose a country from the list.'],
  ])('%j says %j', (result, text) => {
    expect(settingsMessage(result)).toBe(text)
  })
})

// Money wording, proposed and waiting for the user's approval (D42). Amount reasons reuse the texts parseAmount already carries.
describe('moneyMessage', () => {
  const saved = { status: 'saved', entry: { kind: 'expense' }, notes: [] }
  const rej = (reason) => ({ status: 'rejected', reason })
  const cases = [
    [saved, 'add', 'BDT', 'Expense saved.'],
    [{ ...saved, entry: { kind: 'income' } }, 'add', 'BDT', 'Income saved.'],
    [saved, 'edit', 'BDT', 'Entry updated.'],
    [{ status: 'deleted' }, 'delete', 'BDT', 'Entry deleted.'],
    [rej('empty'), 'add', 'BDT', 'Type an amount.'],
    [rej('zero'), 'add', 'BDT', 'The amount must be more than zero.'],
    [rej('sign'), 'add', 'BDT', 'Type digits only, with no minus or plus sign.'],
    [rej('leading_dot'), 'add', 'BDT', 'Start with a digit, for example 0.5.'],
    [rej('comma'), 'add', 'BDT', 'Type digits only, with no commas.'],
    [rej('non_ascii_digit'), 'add', 'BDT', 'Type digits 0 to 9 only.'],
    [rej('letters'), 'add', 'BDT', 'Type digits only.'],
    [rej('decimals'), 'add', 'BDT', 'BDT allows 2 decimal places.'],
    [rej('too_large'), 'add', 'BDT', 'This amount is too large.'],
    [rej('bad_kind'), 'add', 'BDT', 'Choose Income or Expense.'],
    [rej('no_currency'), 'add', 'BDT', 'Choose your country in Settings first.'],
    [rej('unknown_category'), 'add', 'BDT', 'Choose a category from the list.'],
    [rej('bad_date'), 'add', 'BDT', 'Choose a valid date.'],
    [rej('no_entry'), 'edit', 'BDT', 'That entry no longer exists.'],
  ]
  it.each(cases)('%j (%s) says %j', (result, verb, currency, text) => {
    expect(moneyMessage(result, verb, currency)).toBe(text)
  })
  it('gives every case a different message', () => {
    const texts = cases.map(([result, verb, currency]) => moneyMessage(result, verb, currency))
    expect(new Set(texts).size).toBe(texts.length)
  })
  it('uses the right number of decimal places per currency', () => {
    expect(moneyMessage(rej('decimals'), 'add', 'JPY')).toBe('JPY allows 0 decimal places.')
  })
  it('adds the notes about an accepted amount that was changed', () => {
    const notes = [{ message: 'Spaces removed.' }, { message: 'Read as 7.' }]
    expect(moneyMessage({ ...saved, notes }, 'add', 'BDT')).toBe('Expense saved. Spaces removed. Read as 7.')
  })
  it('says an unknown category does not fit the chosen type', () => {
    expect(moneyMessage(rej('unknown_category'), 'add', 'BDT', 'income')).toBe('That category is not an income category.')
    expect(moneyMessage(rej('unknown_category'), 'add', 'BDT', 'expense')).toBe('That category is not an expense category.')
  })
})

describe('categoryMessage', () => {
  it.each([
    [{ status: 'saved' }, 'Category saved.'],
    [{ status: 'rejected', reason: 'blank_name' }, 'Enter a name for the category.'],
    [{ status: 'rejected', reason: 'name_taken' }, 'You already have a category with that name.'],
    [{ status: 'rejected', reason: 'bad_kind' }, 'Choose Income or Expense.'],
  ])('%j says %j', (result, text) => {
    expect(categoryMessage(result)).toBe(text)
  })
})

// To-do wording, proposed and waiting for the user's approval (D42).
describe('taskMessage', () => {
  const saved = { status: 'saved' }
  const rej = (reason) => ({ status: 'rejected', reason })
  const cases = [
    [saved, 'add', 'To-do saved.'],
    [saved, 'edit', 'To-do updated.'],
    [saved, 'tick', 'To-do ticked.'],
    [saved, 'untick', 'To-do unticked.'],
    [{ status: 'deleted' }, 'delete', 'To-do deleted.'],
    [rej('blank_title'), 'add', 'Enter text for the to-do.'],
    [rej('missing_date'), 'add', 'Choose a date.'],
    [rej('missing_time'), 'add', 'Choose a time.'],
    [rej('bad_date'), 'add', 'Choose a valid date.'],
    [rej('bad_time'), 'add', 'Choose a valid time.'],
    [rej('no_task'), 'edit', 'That to-do no longer exists.'],
  ]
  it.each(cases)('%j (%s) says %j', (result, verb, text) => {
    expect(taskMessage(result, verb)).toBe(text)
  })
  it('gives every case a different message', () => {
    const texts = cases.map(([result, verb]) => taskMessage(result, verb))
    expect(new Set(texts).size).toBe(texts.length)
  })
})

describe('reminderMessage', () => {
  it('says nothing when no to-do is due', () => {
    expect(reminderMessage(0)).toBeNull()
  })
  it('says one or many', () => {
    expect(reminderMessage(1)).toBe('1 to-do is due.')
    expect(reminderMessage(3)).toBe('3 to-dos are due.')
  })
})

// Note wording, proposed and waiting for the user's approval (D42).
describe('noteMessage', () => {
  const cases = [
    [{ status: 'saved' }, 'add', 'Note saved.'],
    [{ status: 'saved' }, 'edit', 'Note updated.'],
    [{ status: 'deleted' }, 'delete', 'Note deleted.'],
    [{ status: 'rejected', reason: 'blank_body' }, 'add', 'Enter text for the note.'],
    [{ status: 'rejected', reason: 'no_note' }, 'edit', 'That note no longer exists.'],
  ]
  it.each(cases)('%j (%s) says %j', (result, verb, text) => {
    expect(noteMessage(result, verb)).toBe(text)
  })
  it('gives every case a different message', () => {
    const texts = cases.map(([result, verb]) => noteMessage(result, verb))
    expect(new Set(texts).size).toBe(texts.length)
  })
})

describe('emptyNotesMessage', () => {
  it('says nothing when there are notes', () => {
    expect(emptyNotesMessage(2, '')).toBeNull()
    expect(emptyNotesMessage(1, 'milk')).toBeNull()
  })
  it('says there are no notes yet when nothing is saved', () => {
    expect(emptyNotesMessage(0, '')).toBe('No notes yet.')
    expect(emptyNotesMessage(0, '   ')).toBe('No notes yet.')
  })
  it('says nothing matched when a search finds no note', () => {
    expect(emptyNotesMessage(0, 'zzz')).toBe('No notes match your search.')
  })
})

describe('percentText', () => {
  it('rounds to a whole number', () => {
    expect(percentText(50)).toBe('50%')
    expect(percentText(33.333)).toBe('33%')
    expect(percentText(66.67)).toBe('67%')
    expect(percentText(0)).toBe('0%')
    expect(percentText(100)).toBe('100%')
  })
  it('says no data when there is nothing to count, which is not 0%', () => {
    expect(percentText(null)).toBe('no data')
  })
})

describe('NO_HABITS_THIS_MONTH', () => {
  it('says no habit is listed for the month shown', () => {
    expect(NO_HABITS_THIS_MONTH).toBe('No habits in this month.')
  })
})

describe('emptyDashboardMessage', () => {
  it('gives each empty list its own message', () => {
    const texts = ['habits', 'month', 'day'].map(emptyDashboardMessage)
    expect(texts).toEqual(['No habits yet.', 'No money entries this month.', 'No entries on that day.'])
  })
})

// Charts (user, 2026-12-13). The wording is proposed and waits for the user's approval (D42).
describe('chart tap text', () => {
  it('shows a habit bar as its label and percentage, or no data', () => {
    expect(barTapText({ label: '03', percent: 50 })).toBe('03: 50%')
    expect(barTapText({ label: '2026', percent: null })).toBe('2026: no data')
  })
  it('shows a money bar with its income and expense in the currency', () => {
    expect(moneyBarTapText({ label: '07-13', income: 30000, expense: 10050 }, 'BDT')).toBe('07-13: Income: BDT 300. Expense: BDT 100.50.')
    expect(moneyBarTapText({ label: '01', income: 0, expense: 0 }, 'USD')).toBe('01: Income: USD 0. Expense: USD 0.')
  })
  it('shows a pie slice as its category and amount', () => {
    expect(sliceTapText({ category: 'food', expense: 10050 }, 'BDT')).toBe('food: BDT 100.50')
  })
})

describe('chartEmptyMessage', () => {
  it('gives each empty chart its own message', () => {
    const texts = ['bars', 'money', 'pie'].map(chartEmptyMessage)
    expect(texts).toEqual(['No data to chart yet.', 'No money entries to chart in this range.', 'No spending in this range.'])
  })
})

// Settings (Task 9). The wording is proposed and waits for the user's approval (D42).
describe('storageLine', () => {
  it('says the browser keeps the data when it agreed', () => {
    expect(storageLine(true)).toBe('Storage: kept by the browser.')
  })
  it('warns when the browser did not agree', () => {
    expect(storageLine(false)).toBe('Storage: not guaranteed. Export a backup regularly.')
  })
  it('says nothing was checked yet when no answer is saved', () => {
    expect(storageLine(undefined)).toBe('Storage: not checked yet.')
  })
})

describe('usageLine', () => {
  it('shows the days used, the window and the goal', () => {
    expect(usageLine({ used: 9, window: 14 }, 12)).toBe('Used on 9 of the last 14 days. Goal: 12.')
    expect(usageLine({ used: 0, window: 14 }, 12)).toBe('Used on 0 of the last 14 days. Goal: 12.')
  })
})

// D67 (user, 2026-12-13): approved wording for same-name items that were joined.
describe('joinedText', () => {
  it('says nothing when nothing was joined', () => {
    expect(joinedText(0)).toBe('')
  })
  it.each([
    [1, 'Joined 1 item with the same name.'],
    [2, 'Joined 2 items with the same name.'],
  ])('says how many were joined (%i)', (n, text) => {
    expect(joinedText(n)).toBe(text)
  })
})

// D67 (user, 2026-12-13): approved wording, shown near Choose Folder on Android.
it('words the Android folder hint as approved', () => {
  expect(FOLDER_PROMPT_HINT).toBe('Android asks twice. Tap Allow both times.')
})

// D70 (user, 2026-12-13): shown after a merge changed a habit's dates. Nothing when none changed.
describe('datesText', () => {
  it('is empty when no dates changed', () => {
    expect(datesText([])).toBe('')
    expect(datesText(undefined)).toBe('')
  })
  it('names the habit and its new start date when one changed', () => {
    expect(datesText([{ name: 'Walk', start_date: '2026-12-05' }])).toBe('Walk now starts on 2026-12-05. You can edit its start date.')
  })
  it('counts the habits when several changed', () => {
    const one = { name: 'Walk', start_date: '2026-12-05' }
    expect(datesText([one, { ...one, name: 'Read' }])).toBe('Start dates changed for 2 habits. You can edit them on the Habits screen.')
  })
})

describe('recoveredText (D72)', () => {
  it('says how many entries came back and how many were skipped', () => {
    expect(recoveredText({ restored: 118, skipped: 4 })).toBe('Restored 118 entries. Skipped 4 damaged entries.')
  })
  it('uses the singular for one', () => {
    expect(recoveredText({ restored: 1, skipped: 1 })).toBe('Restored 1 entry. Skipped 1 damaged entry.')
  })
  it('leaves out the skipped sentence when nothing was skipped', () => {
    expect(recoveredText({ restored: 3, skipped: 0 })).toBe('Restored 3 entries.')
  })
  it('says when a whole list or the settings were skipped', () => {
    expect(recoveredText({ restored: 2, skipped: 0, tablesSkipped: 1, settingsIgnored: true })).toBe(
      'Restored 2 entries. A whole list could not be read and was skipped. Some settings in the file were ignored.',
    )
  })
  it('names the kept file only when asked', () => {
    expect(recoveredText({ restored: 2, skipped: 1, kept: true })).toBe(
      'Restored 2 entries. Skipped 1 damaged entry. The damaged file was kept as tessora-backup-damaged.json.',
    )
  })
})

// D78 and the user's answers of 2026-12-30.
describe('Money screen text', () => {
  it('names the settings currency in the status line', () => {
    expect(moneyStatusText('BDT')).toBe('Default currency set to BDT. Amounts format as CODE NUMBER.')
    expect(moneyStatusText('USD')).toBe('Default currency set to USD. Amounts format as CODE NUMBER.')
  })
  it('counts entries, with one entry in the singular', () => {
    expect(entriesText(0)).toBe('0 entries this month')
    expect(entriesText(1)).toBe('1 entry this month')
    expect(entriesText(3)).toBe('3 entries this month')
  })
})

// D78 and the user's answers of 2026-12-30.
describe('Habits screen text', () => {
  it('counts habits in the status line, with one habit in the singular', () => {
    expect(habitsStatusText(0, 'December 2026')).toBe('Ready — 0 habits tracked for December 2026.')
    expect(habitsStatusText(1, 'December 2026')).toBe('Ready — 1 habit tracked for December 2026.')
    expect(habitsStatusText(3, 'January 2027')).toBe('Ready — 3 habits tracked for January 2027.')
  })
  it('says how many check-ins are logged', () => {
    expect(checkinsText(3, 20)).toBe('3 of 20 check-ins logged')
    expect(checkinsText(0, 0)).toBe('0 of 0 check-ins logged')
  })
})

// D22, D63, D78: "due now" is the same count as the reminder on open.
describe('To-dos screen text', () => {
  it('counts the tasks due now in the status line, with one task in the singular', () => {
    expect(tasksStatusText(0)).toBe('0 tasks due now. All three fields are required to add a task.')
    expect(tasksStatusText(1)).toBe('1 task due now. All three fields are required to add a task.')
    expect(tasksStatusText(2)).toBe('2 tasks due now. All three fields are required to add a task.')
  })
  it('names the three groups in the counts label', () => {
    expect(taskCountsText(2, 1, 4)).toBe('2 Pending · 1 Not Done · 4 Done')
  })
  it('has a line for each empty card', () => {
    expect(TASKS_EMPTY).toEqual({
      pending: 'No pending tasks',
      not_done: 'Tasks overdue by more than 24 hours move here and remain tickable.',
      done: 'Completed tasks stay here.',
    })
  })
})

describe('Notes screen text', () => {
  it('counts notes, with one note in the singular', () => {
    expect([0, 1, 2].map(notesCountText)).toEqual(['0 notes', '1 note', '2 notes'])
  })
})
