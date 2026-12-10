import { currencyFor } from '../lib/currencies.js'
import { getMeta, markBackupPending, setMeta } from '../models/meta.js'
import { db } from '../models/schema.js'

// F21, D13: the country picks the currency code. The currency only applies to new entries; saved rows keep their own code.
export async function loadSettings() {
  return { country: (await getMeta('country')) ?? null, currency: (await getMeta('currency')) ?? null }
}

export async function saveCountry(country) {
  const currency = currencyFor(country)
  if (!currency) return { status: 'rejected', reason: 'unknown_country' }
  if ((await getMeta('country')) === country && (await getMeta('currency')) === currency) return { status: 'unchanged', country, currency }
  // country and currency are exported (settings), so a change marks the backup pending.
  await db.transaction('rw', db.meta, async () => {
    await setMeta('country', country)
    await setMeta('currency', currency)
    await markBackupPending()
  })
  return { status: 'saved', country, currency }
}
