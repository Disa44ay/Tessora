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
