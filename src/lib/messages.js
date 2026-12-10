// What the user reads for each habit and settings case (D42). Wording proposed, waiting for the user's approval.
const HABIT_REJECTED = {
  blank_name: 'Enter a name for the habit.',
  name_taken: 'You already have a habit with that name.',
  end_before_start: 'The end date is before the start date.',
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
