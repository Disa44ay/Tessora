import { minorDigits } from './currencies.js'
import { formatMoney } from './money.js'

// What the user reads for each habit and settings case (D42). Wording proposed, waiting for the user's approval.
const HABIT_REJECTED = {
  blank_name: 'Enter a name for the habit.',
  name_taken: 'You already have a habit with that name.',
  no_start_date: 'Choose a start date for the habit.',
  bad_start_date: 'Choose a valid date.',
  no_habit: 'That habit no longer exists.',
}

// verb is 'add', 'edit' or 'delete'.
export function habitMessage(result, verb) {
  if (result.status === 'deleted') return 'Habit deleted.'
  if (result.status === 'saved') return verb === 'add' ? 'Habit saved.' : 'Habit updated.'
  return HABIT_REJECTED[result.reason]
}

const TICK_REJECTED = {
  future_day: 'You cannot tick a day that has not come yet.',
  outside_dates: 'That day is outside this habit’s dates.',
  no_habit: 'That habit no longer exists.',
}

export function tickMessage(result, day, done) {
  if (result.status === 'saved') return `${done ? 'Ticked' : 'Unticked'} ${day}.`
  return TICK_REJECTED[result.reason]
}

export function settingsMessage(result) {
  if (result.status === 'saved') return `Country set to ${result.country}. New entries use ${result.currency}.`
  if (result.status === 'unchanged') return `The country is already ${result.country}.`
  return 'Choose a country from the list.'
}

const AMOUNT_REJECTED = {
  empty: 'Type an amount.',
  zero: 'The amount must be more than zero.',
  sign: 'Type digits only, with no minus or plus sign.',
  leading_dot: 'Start with a digit, for example 0.5.',
  comma: 'Type digits only, with no commas.',
  non_ascii_digit: 'Type digits 0 to 9 only.',
  letters: 'Type digits only.',
  too_large: 'This amount is too large.',
}
const MONEY_REJECTED = {
  bad_kind: 'Choose Income or Expense.',
  no_currency: 'Choose your country in Settings first.',
  unknown_category: 'Choose a category from the list.',
  bad_date: 'Choose a valid date.',
  no_entry: 'That entry no longer exists.',
}

// verb is 'add', 'edit' or 'delete'. currency fills in the decimal-places text; kind (when known) makes the category text exact.
export function moneyMessage(result, verb, currency, kind) {
  if (result.status === 'deleted') return 'Entry deleted.'
  if (result.status === 'saved') {
    const head = verb === 'add' ? (result.entry.kind === 'income' ? 'Income saved.' : 'Expense saved.') : 'Entry updated.'
    return [head, ...(result.notes ?? []).map((n) => n.message)].join(' ')
  }
  if (result.reason === 'decimals') return `${currency} allows ${minorDigits(currency)} decimal places.`
  if (result.reason === 'unknown_category' && kind) return `That category is not ${kind === 'income' ? 'an income' : 'an expense'} category.`
  return AMOUNT_REJECTED[result.reason] ?? MONEY_REJECTED[result.reason]
}

const CATEGORY_REJECTED = {
  blank_name: 'Enter a name for the category.',
  name_taken: 'You already have a category with that name.',
  bad_kind: 'Choose Income or Expense.',
}

export function categoryMessage(result) {
  return result.status === 'saved' ? 'Category saved.' : CATEGORY_REJECTED[result.reason]
}

const TASK_REJECTED = {
  blank_title: 'Enter text for the to-do.',
  missing_date: 'Choose a date.',
  missing_time: 'Choose a time.',
  bad_date: 'Choose a valid date.',
  bad_time: 'Choose a valid time.',
  no_task: 'That to-do no longer exists.',
}
const TASK_SAVED = { add: 'To-do saved.', edit: 'To-do updated.', tick: 'To-do ticked.', untick: 'To-do unticked.' }

// verb is 'add', 'edit', 'tick', 'untick' or 'delete'.
export function taskMessage(result, verb) {
  if (result.status === 'deleted') return 'To-do deleted.'
  if (result.status === 'saved') return TASK_SAVED[verb]
  return TASK_REJECTED[result.reason]
}

// Shown when the app opens: pending to-dos that are due now or earlier. Not-done ones are not counted (user, 2026-12-11).
export function reminderMessage(count) {
  if (count === 0) return null
  return count === 1 ? '1 to-do is due.' : `${count} to-dos are due.`
}

const NOTE_REJECTED = { blank_body: 'Enter text for the note.', no_note: 'That note no longer exists.' }
const NOTE_SAVED = { add: 'Note saved.', edit: 'Note updated.' }

// verb is 'add', 'edit' or 'delete'.
export function noteMessage(result, verb) {
  if (result.status === 'deleted') return 'Note deleted.'
  if (result.status === 'saved') return NOTE_SAVED[verb]
  return NOTE_REJECTED[result.reason]
}

// Shown in place of the list when it has no notes. count is how many the list shows, query is the search text.
export function emptyNotesMessage(count, query) {
  if (count > 0) return null
  return query.trim() ? 'No notes match your search.' : 'No notes yet.'
}

// Dashboard (Task 8). A percentage is shown as a whole number; a period with nothing to count says "no data".
export const percentText = (percent) => (percent === null ? 'no data' : `${Math.round(percent)}%`)

// Shown in place of a dashboard list that has nothing in it. kind is 'habits', 'month' or 'day'.
const EMPTY_DASHBOARD = {
  habits: 'No habits yet.',
  month: 'No money entries this month.',
  day: 'No entries on that day.',
}
export const emptyDashboardMessage = (kind) => EMPTY_DASHBOARD[kind]

// Habits screen: shown in place of the grid rows when no habit has started by the end of the month (user, 2026-12-26: wording taken as the recommended option).
export const NO_HABITS_THIS_MONTH = 'No habits in this month.'
// D78, D79: the quiet line under the header, apart from the messages. title is "December 2026".
export const habitsStatusText = (count, title) => `Ready — ${count} ${count === 1 ? 'habit' : 'habits'} tracked for ${title}.`
export const moneyStatusText = (currency) => `Default currency set to ${currency}. Amounts format as CODE NUMBER.`
export const entriesText = (n) => `${n} ${entries(n)} this month`
export const NO_TRANSACTIONS = 'No transactions logged yet' // user, 2026-12-30: the ledger of an empty month
export const checkinsText = (ticked, countable) => `${ticked} of ${countable} check-ins logged`
export const tasksStatusText = (due) => `${due} ${due === 1 ? 'task' : 'tasks'} due now. All three fields are required to add a task.`
export const taskCountsText = (pending, notDone, done) => `${pending} Pending · ${notDone} Not Done · ${done} Done`
export const TASKS_EMPTY = {
  pending: 'No pending tasks',
  not_done: 'Tasks overdue by more than 24 hours move here and remain tickable.',
  done: 'Completed tasks stay here.',
}
export const NOTES_STATUS = 'Local notes ready. Search matches titles and full body text.'
export const notesCountText = (n) => `${n} ${n === 1 ? 'note' : 'notes'}`
export const TEMPLATE_ADDED = 'Template added. Tap Save Note to save it.'
export const SETTINGS_STATUS = 'Local-first storage active on this browser.'
export const DELETE_CANCELLED = 'Delete cancelled.' // D77: the user cancelled the Confirm delete? question

// Charts (user, 2026-12-13). What a tap on a bar or slice says, and what an empty chart says. kind is 'bars', 'money' or 'pie'.
export const barTapText = (bar) => `${bar.label}: ${percentText(bar.percent)}`
export const moneyBarTapText = (bar, currency) =>
  `${bar.label}: Income: ${formatMoney(bar.income, currency)}. Expense: ${formatMoney(bar.expense, currency)}.`
export const sliceTapText = (slice, currency) => `${slice.category}: ${formatMoney(slice.expense, currency)}`

const EMPTY_CHART = {
  bars: 'No data to chart yet.',
  money: 'No money entries to chart in this range.',
  pie: 'No spending in this range.',
}
export const chartEmptyMessage = (kind) => EMPTY_CHART[kind]

// Settings (Task 9). granted is the saved persist_granted value: true, false, or undefined before the first check.
export function storageLine(granted) {
  if (granted === true) return 'Storage: kept by the browser.'
  if (granted === false) return 'Storage: not guaranteed. Export a backup regularly.'
  return 'Storage: not checked yet.'
}

export const usageLine = ({ used, window }, goal) => `Used on ${used} of the last ${window} days. Goal: ${goal}.`

// D67 (user, 2026-12-13): shown after an import or at app start when same-name items were joined. Nothing when none were.
// D72 (user, 2026-12-23): opt-in recovery of a damaged backup. Wording proposed first; the user will fix details later.
export const RECOVER_CONFIRM = 'Some of this file is damaged. Tessora can restore the entries that are fine and will skip the rest. Continue?'
export const RECOVER_BUTTON = 'Restore Readable Entries'
const entries = (n) => (n === 1 ? 'entry' : 'entries')
export function recoveredText({ restored, skipped, tablesSkipped = 0, settingsIgnored = false, kept = false }) {
  return [
    `Restored ${restored} ${entries(restored)}.`,
    skipped && `Skipped ${skipped} damaged ${entries(skipped)}.`,
    tablesSkipped && 'A whole list could not be read and was skipped.',
    settingsIgnored && 'Some settings in the file were ignored.',
    kept && 'The damaged file was kept as tessora-backup-damaged.json.',
  ]
    .filter(Boolean)
    .join(' ')
}

export const joinedText = (n) => (n ? `Joined ${n} ${n === 1 ? 'item' : 'items'} with the same name.` : '')

// D100: shown after an import kept the older version of a note as a note of its own.
export const keptBothText = (n) => (n ? `Kept both versions of ${n} ${n === 1 ? 'note' : 'notes'} edited on two devices.` : '')

// D70 (user, 2026-12-13): shown after a merge changed the dates of habits that were already here. Nothing when none changed.
// changed is a list of { name, start_date }, the habit as it is now.
export function datesText(changed) {
  if (!changed?.length) return ''
  if (changed.length === 1) return `${changed[0].name} now starts on ${changed[0].start_date}. You can edit its start date.`
  return `Start dates changed for ${changed.length} habits. You can edit them on the Habits screen.`
}

// D67 (user, 2026-12-13): approved wording, shown near Choose Folder on Android.
export const FOLDER_PROMPT_HINT = 'Android asks twice. Tap Allow both times.'
