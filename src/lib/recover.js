import { nameKey } from './names.js'
import { TABLE_FIELDS, settingsProblems, tableProblems } from './validate.js'

// D72 (user, 2026-12-23): opt-in recovery of a backup that reads but has bad rows.
// Pure. It gives back a copy of the file that holds only the rows that pass the normal checks (validateFile accepts it),
// how many rows it kept and skipped, the tables it had to skip whole, and whether it ignored the settings.
// Duplicate rows: the first is kept, the later ones are skipped (the checks flag only the later one).
// Bad settings are removed and unknown tables are dropped, so the device keeps its own settings.
// A tick is kept when its habit is in the file or on the device. A tick of a skipped habit moves to the live device
// habit with the same name (D67), but only when the skipped habit's name itself was readable. Otherwise the tick is skipped.
// deviceHabits: the habits already on the device, as { id, name, deleted_at }.
const badIndexes = (table, rows) => {
  const out = []
  tableProblems(table, rows, out)
  const bad = new Set()
  let whole = false
  for (const p of out) {
    const m = /^[a-z_]+\[(\d+)\]/.exec(p.where ?? '')
    if (m) bad.add(Number(m[1]))
    else whole = true
  }
  return { bad, whole }
}

const readableName = (h) => h !== null && typeof h === 'object' && typeof h.id === 'string' && h.id !== '' && typeof h.name === 'string' && h.name.trim() !== ''

export function splitReadable(file, deviceHabits = []) {
  const data = {}
  const skippedTables = []
  let kept = 0
  let skipped = 0
  const split = {}
  for (const table of Object.keys(TABLE_FIELDS)) {
    const rows = file.data[table]
    if (rows === undefined) {
      data[table] = []
      continue
    }
    const { bad, whole } = badIndexes(table, rows)
    if (whole || !Array.isArray(rows)) {
      data[table] = []
      skippedTables.push(table)
      continue
    }
    if (table === 'habits') {
      // A file habit whose id is a different habit on the device would take that habit's place; it is skipped like any bad row.
      rows.forEach((row, i) => {
        if (!bad.has(i) && deviceHabits.some((h) => h.id === row.id && h.created_at !== undefined && h.created_at !== row.created_at)) bad.add(i)
      })
    }
    split[table] = { bad, rows }
    data[table] = rows.filter((_, i) => !bad.has(i))
    skipped += bad.size
  }

  // A skipped habit with a readable name: its ticks may move to the live device habit of that name.
  // The live device habits come first, then the live habits kept from the file.
  const live = new Map()
  for (const h of [...deviceHabits, ...data.habits]) if (h.deleted_at === null && !live.has(nameKey(h.name))) live.set(nameKey(h.name), h.id)
  const moves = new Map()
  const clashed = new Set()
  const { bad: badHabits = new Set(), rows: habitRows = [] } = split.habits ?? {}
  habitRows.forEach((h, i) => {
    if (!badHabits.has(i)) return
    if (readableName(h) && live.has(nameKey(h.name))) moves.set(h.id, live.get(nameKey(h.name)))
    if (deviceHabits.some((d) => d.id === h.id && d.created_at !== undefined && d.created_at !== h.created_at)) clashed.add(h.id)
  })
  const known = new Set([...data.habits.map((h) => h.id), ...deviceHabits.map((h) => h.id)])
  data.habit_logs = data.habit_logs.flatMap((log) => {
    if (moves.has(log.habit_id)) return [{ ...log, habit_id: moves.get(log.habit_id) }]
    if (known.has(log.habit_id) && !clashed.has(log.habit_id)) return [log]
    skipped++
    return []
  })

  for (const table of Object.keys(data)) kept += data[table].length
  const out = { ...file, data }
  const issues = []
  if (file.settings !== undefined && file.settings !== null) settingsProblems(file.settings, issues)
  const settingsIgnored = issues.length > 0
  if (settingsIgnored) delete out.settings
  return { file: out, kept, skipped, skippedTables, settingsIgnored }
}
