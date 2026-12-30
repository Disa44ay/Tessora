import { minorDigits } from './currencies.js'

// Lakh grouping (1,00,000) for these codes. Every other code, and the fallback, groups in threes (D32).
const LAKH_CODES = ['BDT', 'INR', 'PKR']

// Rejection reasons are stable codes. The text is shown to the user (docs/DECISIONS.md D42).
export class MoneyError extends Error {
  constructor(reason, message) {
    super(message)
    this.name = 'MoneyError'
    this.reason = reason
  }
}

function fail(reason, message) {
  throw new MoneyError(reason, message)
}

function digitsFor(code) {
  const digits = minorDigits(code)
  if (digits === undefined) fail('currency', 'This currency is not supported.')
  return digits
}

// Typed amount to { minor, notes }. minor is integer minor units, by string math (no floats).
// notes lists inputs that were accepted but changed. Throws MoneyError on anything unclear.
export function parseAmount(text, code) {
  const digits = digitsFor(code)
  const trimmed = text.trim()
  const notes = []
  if (trimmed !== text) notes.push({ reason: 'spaces_trimmed', message: 'Spaces removed.' })
  if (trimmed === '') fail('empty', 'Type an amount.')
  if (/^[+-]/.test(trimmed)) fail('sign', 'Type digits only, with no minus or plus sign.')
  if (trimmed.startsWith('.')) fail('leading_dot', 'Start with a digit, for example 0.5.')
  if (trimmed.includes(',')) fail('comma', 'Type digits only, with no commas.')
  if (/[^\x00-\x7f]/.test(trimmed) && /\p{Nd}/u.test(trimmed)) fail('non_ascii_digit', 'Type digits 0 to 9 only.')
  const match = /^(\d+)(?:\.(\d+))?$/.exec(trimmed)
  if (!match) fail('letters', 'Type digits only.')
  const fraction = match[2] ?? ''
  if (fraction.length > digits) fail('decimals', `${code} allows ${digits} decimal places.`)
  const whole = match[1].replace(/^0+(?=\d)/, '')
  const minor = Number(whole + fraction.padEnd(digits, '0'))
  if (!Number.isSafeInteger(minor)) fail('too_large', 'This amount is too large.')
  if (minor === 0) fail('zero', 'The amount must be more than zero.')
  if (whole !== match[1]) {
    notes.push({ reason: 'leading_zeros', message: `Read as ${fraction ? `${whole}.${fraction}` : whole}.` })
  }
  return { minor, notes }
}

export function toMinor(text, code) {
  return parseAmount(text, code).minor
}

function group(whole, code) {
  const text = String(whole)
  if (text.length <= 3) return text
  const head = text.slice(0, -3)
  const tail = text.slice(-3)
  const size = LAKH_CODES.includes(code) ? 2 : 3
  const parts = []
  for (let end = head.length; end > 0; end -= size) parts.unshift(head.slice(Math.max(0, end - size), end))
  return `${parts.join(',')},${tail}`
}

// Integer minor units back to the digits the user types, for an edit field: 10050 BDT -> "100.50", 500 JPY -> "500". No grouping.
export function typedAmount(minor, code) {
  const digits = digitsFor(code)
  const unit = 10 ** digits
  const whole = Math.floor(minor / unit)
  return digits === 0 ? String(whole) : `${whole}.${String(minor % unit).padStart(digits, '0')}`
}

// Integer minor units to "BDT 1,00,000.50". Decimals only when non-zero. No symbol.
export function formatMoney(minor, code) {
  const digits = digitsFor(code)
  // shortcut: a total above 2^53 minor units may be off by a few of them; it must still show, or its entries cannot be edited or deleted.
  if (!Number.isInteger(minor)) throw new Error(`Not a valid amount: ${minor}`)
  const sign = minor < 0 ? '-' : '' // D43
  const abs = Math.abs(minor)
  const unit = 10 ** digits
  const whole = group(Math.floor(abs / unit), code)
  const fraction = abs % unit
  if (fraction === 0) return `${code} ${sign}${whole}`
  return `${code} ${sign}${whole}.${String(fraction).padStart(digits, '0')}`
}
