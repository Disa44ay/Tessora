// Pure habit rules (ROADMAP Task 4, PRD F9). Days are "YYYY-MM-DD" strings, so plain string comparison orders them.

// month is 1 to 12.
export function daysOfMonth(year, month) {
  const count = new Date(year, month, 0).getDate()
  const prefix = `${year}-${String(month).padStart(2, '0')}`
  return Array.from({ length: count }, (_, i) => `${prefix}-${String(i + 1).padStart(2, '0')}`)
}

export function inHabitDates(habit, day) {
  return (!habit.start_date || day >= habit.start_date) && (!habit.end_date || day <= habit.end_date)
}

// Today and past days inside the habit's dates only.
export function canTick(habit, day, today) {
  return day <= today && inHabitDates(habit, day)
}

export function datesProblem(start, end) {
  return start && end && end < start ? 'end_before_start' : null
}

// Exact match: "Gym" and "gym" are different names (user, 2026-12-10). A deleted habit does not block its name.
export function hasHabitName(habits, name, exceptId) {
  return habits.some((h) => !h.deleted_at && h.id !== exceptId && h.name === name)
}
