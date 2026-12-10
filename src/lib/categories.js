// D20. Built-in categories are fixed here and never stored. Custom ones live in the categories table.
export const BUILT_IN = {
  expense: ['bill', 'rent', 'meds', 'grocery', 'tuition fee', 'transport', 'food', 'others'],
  income: ['salary', 'business', 'gift', 'others'],
}
export const DEFAULT_CATEGORY = 'others'

// kind is 'expense' or 'income'; custom is the live categories rows.
export function categoriesFor(kind, custom) {
  return [...BUILT_IN[kind], ...custom.filter((c) => !c.deleted_at && c.kind === kind).map((c) => c.name)]
}

// Exact match, like habit names (user, 2026-12-10). The same name may exist on the other kind.
export function categoryProblem(name, kind, custom) {
  if (!BUILT_IN[kind]) return 'bad_kind'
  if (!name.trim()) return 'blank_name'
  if (categoriesFor(kind, custom).includes(name)) return 'name_taken'
  return null
}
