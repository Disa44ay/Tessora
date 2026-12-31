// D100: a note's history lists the edit times it grew from. Two copies of a note were edited apart when neither grew from the other.
// shortcut: the list grows by one time per save and is never cut, cap it if a note is ever saved thousands of times.
const seen = (row) => [...(row.history ?? []), row.updated_at]

// Everything either copy has seen, without the kept copy's own edit time.
export const joinHistory = (a, b, kept) => [...new Set([...seen(a), ...seen(b)])].filter((t) => t !== kept.updated_at).sort()

// A copy without a history (never edited, or from a version 1 file) cannot tell, so the newest edit wins (D39). So does a delete against an edit.
export function editedApart(a, b) {
  if (!a.history || !b.history || a.deleted_at !== null || b.deleted_at !== null) return false
  if ((a.title || '') === (b.title || '') && a.body === b.body) return false
  return !seen(a).includes(b.updated_at) && !seen(b).includes(a.updated_at)
}

// The older version as a note of its own. Its id and creation time come only from the note and that version, so every device makes the same one
// and a later import matches it. The offset keeps two notes last edited in the same millisecond apart, because a file may not hold one creation time twice.
export const isOlderVersion = (row) => row.id.includes('/') // every other id is a UUID
export function olderVersion(note) {
  const offset = [...note.created_at].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 86_400_000, 0)
  return { ...note, id: `${note.created_at}/${note.updated_at}`, created_at: new Date(Date.parse(note.updated_at) - offset).toISOString() }
}
