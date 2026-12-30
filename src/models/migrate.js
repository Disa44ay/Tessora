// Export files carry a schema_version. Each entry here turns a file of that version into the next one.
// Version 2 added the optional history of a note (D100). A version 1 file does not say what was edited where, so none is made up.
export const CURRENT_VERSION = 2
const MIGRATIONS = { 1: (file) => ({ ...file, schema_version: 2 }) }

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
