import { isFullDay } from './date.js'
import { nameKey } from './names.js'

// Pure habit rules (ROADMAP Task 4, PRD F9). Days are "YYYY-MM-DD" strings, so plain string comparison orders them.

// month is 1 to 12.
export function daysOfMonth(year, month) {
  const count = new Date(year, month, 0).getDate()
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  return Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`)
}

// D78: the starter chips, used everywhere a chip set shows.
export const STARTER_HABITS = ['Morning Hydration', 'Read 20 Pages', '15m Walk', 'No Late Screens']

export function inHabitDates(habit, day) {
  return day >= habit.start_date // no end date (user, 2026-12-26); an end date stored by older data is ignored
}

// Today and past days inside the habit's dates only.
export function canTick(habit, day, today) {
  return day <= today && inHabitDates(habit, day)
}

// D70 as changed (user, 2026-12-26): two copies of a habit keep the earliest start date. End dates are not combined.
export function combineDates(a, b) {
  return { start_date: a.start_date < b.start_date ? a.start_date : b.start_date }
}

// User, 2026-12-26: a habit needs a start date and has no end date.
export function datesProblem(start) {
  if (!start) return 'no_start_date'
  return isFullDay(start) ? null : 'bad_start_date'
}

// D67: "Gym", "gym" and " GYM " are the same name; "Gym2" is not. A deleted habit does not block its name.
export function hasHabitName(habits, name, exceptId) {
  const key = nameKey(name)
  return habits.some((h) => !h.deleted_at && h.id !== exceptId && nameKey(h.name) === key)
}
