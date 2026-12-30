import 'fake-indexeddb/auto'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCategory, addEntry, deleteEntry, editEntry, loadMoney } from '../../src/controllers/money.js'
import { getMeta, setMeta } from '../../src/models/meta.js'
import { db } from '../../src/models/schema.js'

const base = { kind: 'expense', amount: '100.50', description: 'lunch', category: 'food', day: '2026-12-06' }

beforeEach(async () => {
  await Promise.all(db.tables.map((t) => t.clear()))
  await setMeta('currency', 'BDT')
})

// Each rejected case returns its own stable reason; the screen turns it into a message (D42, rule 4).
describe('addEntry', () => {
  it('saves integer minor units with the device currency and marks the backup pending (D9, F21)', async () => {
    const out = await addEntry(base)
    expect(out.status).toBe('saved')
    expect(out.entry).toMatchObject({ kind: 'expense', amount_minor: 10050, currency: 'BDT', description: 'lunch', category: 'food' })
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it('stores the chosen day as 12:00 local time, so the day is the same on any device', async () => {
    const { entry } = await addEntry(base)
    const d = new Date(entry.occurred_at)
    expect([d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours()]).toEqual([2026, 12, 6, 12])
  })
  it('defaults the category to others and the description to empty', async () => {
    const { entry } = await addEntry({ kind: 'income', amount: '5', day: '2026-12-06' })
    expect(entry).toMatchObject({ category: 'others', description: '', kind: 'income' })
  })
  it('accepts a custom category of the same kind only', async () => {
    await addCategory({ name: 'pets', kind: 'expense' })
    expect((await addEntry({ ...base, category: 'pets' })).status).toBe('saved')
    expect(await addEntry({ ...base, kind: 'income', category: 'pets' })).toEqual({ status: 'rejected', reason: 'unknown_category' })
  })
  it('hands back the notes about an accepted amount that was changed', async () => {
    const out = await addEntry({ ...base, amount: ' 007 ' })
    expect(out.entry.amount_minor).toBe(700)
    expect(out.notes.map((n) => n.reason)).toEqual(['spaces_trimmed', 'leading_zeros'])
  })
  it.each([
    ['empty', ''],
    ['zero', '0'],
    ['sign', '-5'],
    ['comma', '1,000'],
    ['letters', '12abc'],
    ['non_ascii_digit', '১২৩'],
    ['decimals', '1.234'],
    ['too_large', '99999999999999999999'],
    ['leading_dot', '.5'],
  ])('rejects %s amount %j and saves nothing (D30, D32)', async (reason, amount) => {
    expect(await addEntry({ ...base, amount })).toEqual({ status: 'rejected', reason })
    expect(await db.money.count()).toBe(0)
  })
  it('treats a missing amount as empty', async () => {
    expect(await addEntry({ ...base, amount: undefined })).toEqual({ status: 'rejected', reason: 'empty' })
  })
  it('rejects when no country has been chosen', async () => {
    await db.meta.delete('currency')
    expect(await addEntry(base)).toEqual({ status: 'rejected', reason: 'no_currency' })
  })
  it('rejects an unknown kind, an unknown category and a bad date', async () => {
    expect(await addEntry({ ...base, kind: 'transfer' })).toEqual({ status: 'rejected', reason: 'bad_kind' })
    expect(await addEntry({ ...base, category: 'nope' })).toEqual({ status: 'rejected', reason: 'unknown_category' })
    expect(await addEntry({ ...base, day: '2026-02-30' })).toEqual({ status: 'rejected', reason: 'bad_date' })
    expect(await addEntry({ ...base, day: '' })).toEqual({ status: 'rejected', reason: 'bad_date' })
  })
})

describe('editEntry', () => {
  it('changes amount, description, category and date, keeps kind and currency', async () => {
    const { entry } = await addEntry(base)
    await setMeta('currency', 'USD') // the device currency changed after the entry was saved
    const out = await editEntry(entry.id, { amount: '20', description: 'dinner', category: 'bill', day: '2026-12-07' })
    expect(out.status).toBe('saved')
    expect(out.entry).toMatchObject({ amount_minor: 2000, currency: 'BDT', kind: 'expense', description: 'dinner', category: 'bill' })
    expect(new Date(out.entry.occurred_at).getDate()).toBe(7)
  })
  it('changes only what is given', async () => {
    const { entry } = await addEntry(base)
    const out = await editEntry(entry.id, { description: 'late lunch' })
    expect(out.entry).toMatchObject({ amount_minor: 10050, description: 'late lunch', category: 'food' })
  })
  it('rejects the same bad inputs as adding, and changes nothing', async () => {
    const { entry } = await addEntry(base)
    expect(await editEntry(entry.id, { amount: '0' })).toEqual({ status: 'rejected', reason: 'zero' })
    expect(await editEntry(entry.id, { amount: '1,0' })).toEqual({ status: 'rejected', reason: 'comma' })
    expect(await editEntry(entry.id, { category: 'salary' })).toEqual({ status: 'rejected', reason: 'unknown_category' })
    expect(await editEntry(entry.id, { day: 'x' })).toEqual({ status: 'rejected', reason: 'bad_date' })
    expect((await db.money.get(entry.id)).amount_minor).toBe(10050)
  })
  it('says so when the entry no longer exists', async () => {
    const { entry } = await addEntry(base)
    await deleteEntry(entry.id)
    expect(await editEntry(entry.id, { description: 'x' })).toEqual({ status: 'rejected', reason: 'no_entry' })
  })
})

describe('deleteEntry', () => {
  it('soft deletes: the row stays, the list hides it (core rule 6)', async () => {
    const { entry } = await addEntry(base)
    expect(await deleteEntry(entry.id)).toEqual({ status: 'deleted' })
    expect((await db.money.get(entry.id)).deleted_at).not.toBeNull()
    expect((await loadMoney(2026, 12)).entries).toHaveLength(0)
  })
  it('says so when the entry no longer exists', async () => {
    const { entry } = await addEntry(base)
    await deleteEntry(entry.id)
    expect(await deleteEntry(entry.id)).toEqual({ status: 'rejected', reason: 'no_entry' })
  })
})

describe('addCategory', () => {
  it('saves a custom category', async () => {
    const out = await addCategory({ name: 'pets', kind: 'expense' })
    expect(out.status).toBe('saved')
    expect(out.category).toMatchObject({ name: 'pets', kind: 'expense' })
    expect(await getMeta('backup_pending')).toBeTruthy()
  })
  it('rejects a blank name, a repeated name and a bad kind', async () => {
    await addCategory({ name: 'pets', kind: 'expense' })
    expect(await addCategory({ name: ' ', kind: 'expense' })).toEqual({ status: 'rejected', reason: 'blank_name' })
    expect(await addCategory({ name: 'pets', kind: 'expense' })).toEqual({ status: 'rejected', reason: 'name_taken' })
    expect(await addCategory({ name: 'food', kind: 'expense' })).toEqual({ status: 'rejected', reason: 'name_taken' })
    expect(await addCategory({ name: 'Pets', kind: 'expense' })).toEqual({ status: 'rejected', reason: 'name_taken' }) // D67
    expect(await addCategory({ name: 'x', kind: 'transfer' })).toEqual({ status: 'rejected', reason: 'bad_kind' })
    expect(await db.categories.count()).toBe(1)
  })
})

describe('loadMoney', () => {
  it('lists this month newest first, with income and expense totals per currency and no net (D38)', async () => {
    await addEntry({ ...base, amount: '100', day: '2026-12-01' })
    await addEntry({ ...base, amount: '50.50', day: '2026-12-09' })
    await addEntry({ kind: 'income', amount: '300', day: '2026-12-05' })
    await addEntry({ ...base, amount: '999', day: '2026-11-30' }) // another month
    const out = await loadMoney(2026, 12)
    expect(out.entries.map((e) => e.occurred_at.slice(0, 10)).length).toBe(3)
    expect(out.entries.map((e) => e.amount_minor)).toEqual([5050, 30000, 10000])
    expect(out.totals).toEqual([{ currency: 'BDT', income: 30000, expense: 15050 }])
    expect(out.totals[0]).not.toHaveProperty('net')
  })
  it('gives the month it read and its spending by category, largest first, without income, other months or deleted entries', async () => {
    await addEntry({ ...base, amount: '10', category: 'food', day: '2026-12-01' })
    await addEntry({ ...base, amount: '20', category: 'rent', day: '2026-12-31' })
    await addEntry({ ...base, amount: '5', category: 'food', day: '2026-12-02' })
    await addEntry({ kind: 'income', amount: '300', day: '2026-12-05' })
    await addEntry({ ...base, amount: '999', day: '2026-11-30' })
    const gone = await addEntry({ ...base, amount: '70', category: 'meds', day: '2026-12-03' })
    await deleteEntry(gone.entry.id)
    const out = await loadMoney(2026, 12)
    expect([out.year, out.month]).toEqual([2026, 12])
    expect(out.categories).toEqual([
      { currency: 'BDT', category: 'rent', expense: 2000 },
      { currency: 'BDT', category: 'food', expense: 1500 },
    ])
  })
  it('keeps currencies apart and never adds them together', async () => {
    await addEntry({ ...base, amount: '10', day: '2026-12-01' })
    await setMeta('currency', 'USD')
    await addEntry({ ...base, amount: '5', day: '2026-12-02' })
    const { totals } = await loadMoney(2026, 12)
    expect(totals).toEqual([
      { currency: 'BDT', income: 0, expense: 1000 },
      { currency: 'USD', income: 0, expense: 500 },
    ])
  })
  it('returns the custom categories and an empty list for an empty month', async () => {
    await addCategory({ name: 'pets', kind: 'expense' })
    const out = await loadMoney(2026, 12)
    expect(out.entries).toEqual([])
    expect(out.totals).toEqual([])
    expect(out.custom.map((c) => c.name)).toEqual(['pets'])
  })
})

describe('a year typed with too few digits', () => {
  it('is refused when adding and editing, and never stored as 19xx', async () => {
    const saved = await addEntry({ kind: 'expense', amount: '5', day: '2026-12-30' })
    for (const day of ['0026-12-30', '0202-12-30']) {
      expect(await addEntry({ kind: 'expense', amount: '5', day })).toEqual({ status: 'rejected', reason: 'bad_date' })
      expect(await editEntry(saved.entry.id, { day })).toEqual({ status: 'rejected', reason: 'bad_date' })
    }
    expect(await db.money.count()).toBe(1)
  })
})
