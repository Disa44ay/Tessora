import Dexie from 'dexie'

// The tables the app writes through repo.js. meta and snapshots have their own code.
export const USER_TABLES = ['tasks', 'notes', 'money', 'categories', 'habits', 'habit_logs']

// The database name is a placeholder. Renaming it later leaves existing data behind in the old database, so pick the final name before the first release.
export const db = new Dexie('tessora')

// Never edit an existing version() block: browsers that already ran it would break. Add a new one.
db.version(1).stores({ meta: 'key' })

// Only the key and the fields we search by are listed. IndexedDB does not index null, so deleted_at is not indexed: filter it in JS.
db.version(2).stores({
  tasks: 'id',
  notes: 'id',
  money: 'id',
  categories: 'id',
  habits: 'id',
  habit_logs: 'id, [habit_id+date]',
  snapshots: 'id',
  undo_log: '++seq', // device-only, never exported
})

// Undo was dropped (user decision, 2026-12-07). v2 browsers still hold an undo_log; null deletes it.
db.version(3).stores({ undo_log: null })
