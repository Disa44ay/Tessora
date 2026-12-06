import { minorDigits } from './currencies.js'

// Commas are grouping only: 1,000,000 or lakh style 12,34,567. The last group has exactly 3 digits.
const AMOUNT = /^(\d+|\d{1,3}(?:,\d{3})+|\d{1,2}(?:,\d{2})*,\d{3})(?:\.(\d+))?$/

function digitsFor(code) {
  const digits = minorDigits(code)
  if (digits === undefined) throw new Error(`Unknown currency code: ${code}`)
  return digits
}

// Typed amount to integer minor units, by string math (no floats). Throws on anything unclear.
export function toMinor(text, code) {
  const digits = digitsFor(code)
  const match = AMOUNT.exec(text.trim())
  if (!match) throw new Error(`Not a valid amount: ${text}`)
  const fraction = match[2] ?? ''
  if (fraction.length > digits) throw new Error(`Too many decimals for ${code}: ${text}`)
  const minor = Number(match[1].replaceAll(',', '') + fraction.padEnd(digits, '0'))
  if (!Number.isSafeInteger(minor)) throw new Error(`Amount too large: ${text}`)
  if (minor === 0) throw new Error('Amount must be more than zero')
  return minor
}

// Integer minor units to "BDT 100.50". Decimals only when non-zero. No symbol, no separator.
export function formatMoney(minor, code) {
  const digits = digitsFor(code)
  if (!Number.isSafeInteger(minor) || minor < 0) throw new Error(`Not a valid amount: ${minor}`)
  const unit = 10 ** digits
  const whole = Math.floor(minor / unit)
  const fraction = minor % unit
  if (fraction === 0) return `${code} ${whole}`
  return `${code} ${whole}.${String(fraction).padStart(digits, '0')}`
}
