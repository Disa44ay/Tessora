// "YYYY-MM-DD" in the device's own time zone. toISOString() would give the UTC day, which is wrong near midnight.
export function localDate(d) {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}

// Mockup 03: "December 2026" and "Mon, Dec 14". Fixed English, like the text around them. month is 1 to 12.
export const monthTitle = (year, month) => new Date(year, month - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
export const fullDate = (d) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) // "Dec 14, 2026"
export const dayTitle = (day) => new Date(`${day}T12:00:00`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
