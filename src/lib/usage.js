import { localDate } from './date.js'

// The 2-week usage gate (PRD section 6): used on at least 12 of the last 14 days. Counted on the device from created_at; nothing is sent anywhere.
export const GATE_DAYS = 14
export const GATE_GOAL = 12

// createdAts: ISO times. today: "YYYY-MM-DD" in the device's time zone. The window is today and the 13 days before it.
export function daysUsed(createdAts, today) {
  const first = new Date(`${today}T12:00:00`) // local noon: stepping whole days never skips a date at a clock change
  first.setDate(first.getDate() - (GATE_DAYS - 1))
  const start = localDate(first)
  const days = new Set()
  for (const iso of createdAts) {
    const day = localDate(new Date(iso))
    if (day >= start && day <= today) days.add(day)
  }
  return { used: days.size, window: GATE_DAYS }
}
