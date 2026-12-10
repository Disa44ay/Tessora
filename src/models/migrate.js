// Export files carry a schema_version. Each entry here turns a file of that version into the next one.
// Empty on purpose: version 1 is the first format (ARCHITECTURE "Import / merge rule", step 2).
export const CURRENT_VERSION = 1
const MIGRATIONS = {}

export function migrate(file) {
  let version = file.schema_version
  if (!Number.isInteger(version) || version < 1 || version > CURRENT_VERSION) {
    throw new Error(`No migration path from version ${version}`)
  }
  let out = file
  while (version < CURRENT_VERSION) {
    if (!MIGRATIONS[version]) throw new Error(`No migration from version ${version}`)
    out = MIGRATIONS[version](out)
    version += 1
  }
  return out
}
