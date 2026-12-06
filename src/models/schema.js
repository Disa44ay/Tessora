import Dexie from 'dexie'

// The database name is a placeholder. Renaming it later leaves existing data behind in the old database, so pick the final name before the first release.
export const db = new Dexie('app')

db.version(1).stores({ meta: 'key' })
