// "YYYY-MM-DD" in the device's own time zone. toISOString() would give the UTC day, which is wrong near midnight.
export function localDate(d) {
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${month}-${day}`
}
