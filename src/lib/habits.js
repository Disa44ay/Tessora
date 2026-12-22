import { nameKey } from './names.js'

// Pure habit rules (ROADMAP Task 4, PRD F9). Days are "YYYY-MM-DD" strings, so plain string comparison orders them.

// month is 1 to 12.
export function daysOfMonth(year, month) {
  const count = new Date(year, month, 0).getDate()
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  return Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`)
}

export function inHabitDates(habit, day) {
  return day >= habit.start_date && day <= habit.end_date // both dates are required (user, 2026-12-13)
}

// Today and past days inside the habit's dates only.
export function canTick(habit, day, today) {
  return day <= today && inHabitDates(habit, day)
}

// D70 (user, 2026-12-13): two copies of a habit keep the earliest start date and the latest end date.
export function combineDates(a, b) {
  return {
    start_date: a.start_date < b.start_date ? a.start_date : b.start_date,
    end_date: a.end_date > b.end_date ? a.end_date : b.end_date,
  }
}

// User, 2026-12-13: both dates are required. The start is named first when both are missing.
export function datesProblem(start, end) {
  if (!start) return 'no_start_date'
  if (!end) return 'no_end_date'
  return end < start ? 'end_before_start' : null
}

// D67: "Gym", "gym" and " GYM " are the same name; "Gym2" is not. A deleted habit does not block its name.
export function hasHabitName(habits, name, exceptId) {
  const key = nameKey(name)
  return habits.some((h) => !h.deleted_at && h.id !== exceptId && nameKey(h.name) === key)
}
