import { formatMoney } from '../lib/money.js'

// User, 2026-12-30: an amount such as "BDT 250" stays on one line.
export const Amount = ({ minor, currency }) => <span className="amount">{formatMoney(minor, currency)}</span>
