// "YYYY-MM-DD" in the device's own time zone. toISOString() would give the UTC day, which is wrong near midnight.
export function localDate(d) {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

// A real calendar day with a full year. "0026-12-30", from typing the year as 26, is not one: the browser would store it as 1926.
export const isFullDay = (day) => localDate(new Date(`${day}T12:00:00`)) === day

// Mockup 03: "December 2026" and "Mon, Dec 14". Fixed English, like the text around them. month is 1 to 12.
export const monthTitle = (year, month) => new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
export const fullDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) // "Dec 14, 2026"
// A daily copy's id is its day. The copy a restore takes has its time after the day (D97), so that shows too: "Dec 14, 2026, 2:05:09 PM", with seconds because two restores can share a minute (D99).
export const copyTitle = (id) => (id.length === 10 ? fullDate(new Date(`${id}T12:00:00`)) : new Date(id.slice(11)).toLocaleString('en-US', { dateStyle: 'medium', timeStyle: 'medium' }))
export const dayTitle = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
