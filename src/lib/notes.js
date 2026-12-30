// Search finds text in the title or the body, ignoring case and spaces around the search text; part of a word matches (user, 2026-12-11).
// toLowerCase only: scripts without case, such as Bangla, match as typed.
export function matchesSearch(note, query) {
  const q = (query ?? '').trim().toLowerCase()
  if (!q) return true
  return `${note.title ?? ''}\n${note.body}`.toLowerCase().includes(q)
}

// Newest edit first (user, 2026-12-11). Returns a new list.
export function sortNotes(notes) {
  return [...notes].sort((a, b) => (a.updated_at !== b.updated_at ? (a.updated_at < b.updated_at ? 1 : -1) : a.created_at < b.created_at ? 1 : -1))
}

// D78: tapping one fills the New Note body. hint is the line shown under the name.
export const NOTE_TEMPLATES = [
  { name: 'Daily Reflection', hint: 'Three things that went well today...', body: 'Three things that went well today:\n\n1.\n2.\n3.' },
  { name: 'Meeting & Class Notes', hint: 'Key takeaways and follow-up actions...', body: 'Key takeaways:\n\nFollow-up actions:' },
  { name: 'Project Scratchpad', hint: 'Quick ideas, links, and rough outlines...', body: 'Ideas:\n\nLinks:\n\nRough outline:' },
]
