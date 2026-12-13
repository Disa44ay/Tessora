import { describe, expect, it } from 'vitest'
import { BUILT_IN, DEFAULT_CATEGORY, categoriesFor, categoryProblem } from '../../src/lib/categories.js'

// D20: built-in categories, default "others". Custom ones are added by the user and cannot repeat a name of the same kind.
describe('built-in categories (D20)', () => {
  it('has the expense and income lists from D20', () => {
    expect(BUILT_IN.expense).toEqual(['bill', 'rent', 'meds', 'grocery', 'tuition fee', 'transport', 'food', 'others'])
    expect(BUILT_IN.income).toEqual(['salary', 'business', 'gift', 'others'])
  })
  it('defaults to others', () => {
    expect(DEFAULT_CATEGORY).toBe('others')
  })
})

describe('categoriesFor', () => {
  const custom = [
    { name: 'pets', kind: 'expense', deleted_at: null },
    { name: 'freelance', kind: 'income', deleted_at: null },
    { name: 'old', kind: 'expense', deleted_at: '2026-12-01T00:00:00.000Z' },
  ]
  it('lists built-in names first, then the custom ones of that kind', () => {
    expect(categoriesFor('expense', custom).slice(-2)).toEqual(['others', 'pets'])
    expect(categoriesFor('income', custom)).toEqual(['salary', 'business', 'gift', 'others', 'freelance'])
  })
  it('works with no custom categories', () => {
    expect(categoriesFor('income', [])).toEqual(BUILT_IN.income)
  })
})

describe('categoryProblem', () => {
  const custom = [{ name: 'pets', kind: 'expense', deleted_at: null }]
  it('accepts a new name', () => {
    expect(categoryProblem('vet', 'expense', custom)).toBeNull()
  })
  it.each([[''], ['   ']])('rejects a blank name %j', (name) => {
    expect(categoryProblem(name, 'expense', custom)).toBe('blank_name')
  })
  it('rejects a name already used by a built-in or custom category of the same kind', () => {
    expect(categoryProblem('food', 'expense', custom)).toBe('name_taken')
    expect(categoryProblem('pets', 'expense', custom)).toBe('name_taken')
  })
  // D67 (user, 2026-12-13, replacing the exact-match part of D61): capitals and spaces at the ends do not make a new name.
  it('rejects a case or end-space variant of a built-in or custom name of the same kind (D67)', () => {
    expect(categoryProblem('Food', 'expense', custom)).toBe('name_taken')
    expect(categoryProblem(' PETS ', 'expense', custom)).toBe('name_taken')
    expect(categoryProblem('Tuition Fee', 'expense', custom)).toBe('name_taken')
  })
  it('allows a different name such as pets2', () => {
    expect(categoryProblem('pets2', 'expense', custom)).toBeNull()
  })
  it('allows the same name on the other kind', () => {
    expect(categoryProblem('pets', 'income', custom)).toBeNull()
    expect(categoryProblem('food', 'income', custom)).toBeNull()
  })
  it('rejects an unknown kind', () => {
    expect(categoryProblem('x', 'transfer', custom)).toBe('bad_kind')
  })
})
