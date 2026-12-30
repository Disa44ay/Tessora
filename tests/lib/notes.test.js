import { describe, expect, it } from 'vitest'
import { matchesSearch, NOTE_TEMPLATES, sortNotes } from '../../src/lib/notes.js'

const note = (over) => ({ id: 'a', title: '', body: 'text', updated_at: '2026-12-10T09:00:00.000Z', created_at: '2026-12-10T09:00:00.000Z', ...over })

// ROADMAP Task 7: search finds text in the title or the body. Case is ignored and part of a word matches (user, 2026-12-11).
describe('matchesSearch', () => {
  it('finds text in the body', () => {
    expect(matchesSearch(note({ body: 'Buy milk and eggs' }), 'milk')).toBe(true)
  })
  it('finds text in the title', () => {
    expect(matchesSearch(note({ title: 'Shopping list', body: 'x' }), 'shopping')).toBe(true)
  })
  it('ignores upper and lower case', () => {
    expect(matchesSearch(note({ body: 'Gym at six' }), 'GYM')).toBe(true)
    expect(matchesSearch(note({ title: 'GYM' }), 'gym')).toBe(true)
  })
  it('matches part of a word', () => {
    expect(matchesSearch(note({ body: 'current account' }), 'rent')).toBe(true)
  })
  it('matches a phrase with a space in it', () => {
    expect(matchesSearch(note({ body: 'Buy milk and eggs' }), 'milk and')).toBe(true)
  })
  it('does not match text that is not there', () => {
    expect(matchesSearch(note({ title: 'a', body: 'b' }), 'zzz')).toBe(false)
  })
  it('matches every note for an empty or blank search', () => {
    expect(matchesSearch(note(), '')).toBe(true)
    expect(matchesSearch(note(), '   ')).toBe(true)
    expect(matchesSearch(note(), undefined)).toBe(true)
  })
  it('ignores spaces around the search text', () => {
    expect(matchesSearch(note({ body: 'milk' }), '  milk ')).toBe(true)
  })
  it('works for a note with no title', () => {
    expect(matchesSearch(note({ title: null, body: 'hello' }), 'hello')).toBe(true)
    expect(matchesSearch(note({ title: undefined, body: 'hello' }), 'null')).toBe(false)
  })
  it('does not treat search characters as a pattern', () => {
    expect(matchesSearch(note({ body: 'a.b (c)' }), 'a.b (c)')).toBe(true)
    expect(matchesSearch(note({ body: 'axb' }), 'a.b')).toBe(false)
  })
})

// User, 2026-12-11: newest first, by last edit.
describe('sortNotes', () => {
  it('puts the most recently edited note first', () => {
    const list = [
      note({ id: 'old', updated_at: '2026-12-01T00:00:00.000Z' }),
      note({ id: 'new', updated_at: '2026-12-09T00:00:00.000Z' }),
      note({ id: 'mid', updated_at: '2026-12-05T00:00:00.000Z' }),
    ]
    expect(sortNotes(list).map((n) => n.id)).toEqual(['new', 'mid', 'old'])
  })
  it('breaks a tie with the newer created_at, and does not change the list it is given', () => {
    const list = [note({ id: 'a', created_at: '2026-12-01T00:00:00.000Z' }), note({ id: 'b', created_at: '2026-12-02T00:00:00.000Z' })]
    expect(sortNotes(list).map((n) => n.id)).toEqual(['b', 'a'])
    expect(list.map((n) => n.id)).toEqual(['a', 'b'])
  })
})

// D78: each part on its own line, with a blank line between parts.
describe('NOTE_TEMPLATES', () => {
  it('has the three approved texts', () => {
    expect(NOTE_TEMPLATES.map((t) => [t.name, t.body])).toEqual([
      ['Daily Reflection', 'Three things that went well today:\n\n1.\n2.\n3.'],
      ['Meeting & Class Notes', 'Key takeaways:\n\nFollow-up actions:'],
      ['Project Scratchpad', 'Ideas:\n\nLinks:\n\nRough outline:'],
    ])
  })
})
