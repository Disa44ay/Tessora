import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { loadSettings, saveCountry } from '../../src/controllers/settings.js'
import { getMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
})

// D13, F21: the country sets the currency code. Each case returns its own stable status or reason (D42, rule 4).
describe('saveCountry', () => {
  it('saves the country and its currency code and marks the backup pending', async () => {
    expect(await saveCountry('Bangladesh')).toEqual({ status: 'saved', country: 'Bangladesh', currency: 'BDT' })
    expect(await getMeta('country')).toBe('Bangladesh')
    expect(await getMeta('currency')).toBe('BDT')
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it('changes the country later and takes the new currency', async () => {
    await saveCountry('Bangladesh')
    expect(await saveCountry('Japan')).toMatchObject({ status: 'saved', currency: 'JPY' })
    expect(await getMeta('currency')).toBe('JPY')
  })
  it('says unchanged, and writes nothing, when the country is already set', async () => {
    await saveCountry('India')
    await db.meta.delete('backup_pending')
    expect(await saveCountry('India')).toEqual({ status: 'unchanged', country: 'India', currency: 'INR' })
    expect(await getMeta('backup_pending')).toBeUndefined()
  })
  it.each([[''], ['Narnia'], [undefined], [null], ['bangladesh']])('rejects %j that is not in the list', async (country) => {
    expect(await saveCountry(country)).toEqual({ status: 'rejected', reason: 'unknown_country' })
    expect(await getMeta('country')).toBeUndefined()
  })
  it('does not touch money rows already saved in another currency (F21: only new entries change)', async () => {
    await db.money.add({ id: 'm1', amount_minor: 100, currency: 'USD' })
    await saveCountry('Bangladesh')
    expect((await db.money.get('m1')).currency).toBe('USD')
  })
})

describe('loadSettings', () => {
  it('returns nulls before a country is chosen', async () => {
    expect(await loadSettings()).toEqual({ country: null, currency: null })
  })
  it('returns the saved country and currency', async () => {
    await saveCountry('Canada')
    expect(await loadSettings()).toEqual({ country: 'Canada', currency: 'CAD' })
  })
})
