import { localDate } from './date.js'

const DAY_MS = 86_400_000

// D22: unticked and 24 hours past the due time is "not done". Computed here, never stored.
export function statusOf(task, now) {
  if (task.done) return 'done'
  return now.getTime() - Date.parse(task.due) >= DAY_MS ? 'not_done' : 'pending'
}

// Pending by earliest due first, then not done, then done (user, 2026-12-11). Returns a new list.
export function sortTasks(tasks, now) {
  const rank = { pending: 0, not_done: 1, done: 2 }
  return [...tasks].sort((a, b) => rank[statusOf(a, now)] - rank[statusOf(b, now)] || Date.parse(a.due) - Date.parse(b.due))
}

// D79: Today's Focus is the first three of today's pending to-dos, earliest due first. Pending is D22's; "today" is the local date of the due time.
export function focusTasks(tasks, now) {
  const today = localDate(now)
  const pending = tasks.filter((t) => statusOf(t, now) === 'pending' && localDate(new Date(t.due)) === today)
  return sortTasks(pending, now).slice(0, 3)
}

// The reminder on open counts pending to-dos whose due time has come. Not-done ones are not counted (user, 2026-12-11).
export function reminderCount(tasks, now) {
  return tasks.filter((t) => statusOf(t, now) === 'pending' && Date.parse(t.due) <= now.getTime()).length
}

// Local "YYYY-MM-DD" and "HH:MM" to the stored UTC time, or { reason }.
// A local time that does not exist (the hour skipped when clocks go forward) is bad_time.
export function dueFromLocal(day, time) {
  if (!day) return { reason: 'missing_date' }
  if (!time) return { reason: 'missing_time' }
  const d = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day)
  const t = /^(\d{2}):(\d{2})$/.exec(time)
  const date = d && new Date(+d[1], +d[2] - 1, +d[3])
  if (!date || localDate(date) !== day) return { reason: 'bad_date' }
  if (!t || +t[1] > 23 || +t[2] > 59) return { reason: 'bad_time' }
  const when = new Date(+d[1], +d[2] - 1, +d[3], +t[1], +t[2])
  if (when.getHours() !== +t[1] || when.getMinutes() !== +t[2]) return { reason: 'bad_time' }
  return when.toISOString()
}

// The stored time back to the local day and time for an edit form.
export function localParts(iso) {
  const d = new Date(iso)
  const pad = (n) => String(n).padStart(2, '0')
  return { day: localDate(d), time: `${pad(d.getHours())}:${pad(d.getMinutes())}` }
}
