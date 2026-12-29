import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { splitReadable } from '../../src/lib/recover.js'
import { validateFile } from '../../src/lib/validate.js'

// D72 (user, 2026-12-23): opt-in recovery of a file that reads but has bad rows.
// Bad rows are skipped, every good row is kept, and the result passes the normal checks.
const FIXTURE = readFileSync(new URL('../fixtures/export-v1.json', import.meta.url), 'utf8')
const fresh = () => JSON.parse(FIXTURE)
const HABIT = '55555555-5555-4555-8555-555555555555'

const habit = (n, extra = {}) => ({
  id: `aaaaaaaa-0000-4000-8000-00000000000${n}`,
  created_at: `2026-12-0${n}T09:00:00.000Z`,
  updated_at: `2026-12-0${n}T09:00:00.000Z`,
  deleted_at: null,
  name: `habit${n}`,
  start_date: '2026-12-01',
  end_date: '2026-12-31',
  ...extra,
})
const tick = (n, habitId, extra = {}) => ({
  id: `bbbbbbbb-0000-4000-8000-00000000000${n}`,
  created_at: `2026-12-1${n}T09:00:00.000Z`,
  updated_at: `2026-12-1${n}T09:00:00.000Z`,
  deleted_at: null,
  habit_id: habitId,
  date: `2026-12-1${n}`,
  done: true,
  ...extra,
})
const deviceHabit = (name, id = 'dddddddd-0000-4000-8000-000000000001') => ({ id, name, deleted_at: null })

describe('splitReadable', () => {
  it('keeps a good file as it is and skips nothing', () => {
    const out = splitReadable(fresh(), [])
    expect(out.skipped).toBe(0)
    expect(out.kept).toBe(7)
    expect(out.settingsIgnored).toBe(false)
    expect(out.file.data).toEqual(fresh().data)
    expect(out.file.settings).toEqual(fresh().settings)
  })

  it('skips only the bad row and keeps the others in its table', () => {
    const file = fresh()
    file.data.notes.push({ ...file.data.notes[0], id: 'n2', created_at: '2026-12-09T08:00:00.000Z', body: 7 })
    const out = splitReadable(file, [])
    expect(out.skipped).toBe(1)
    expect(out.file.data.notes).toHaveLength(2)
    expect(() => validateFile(out.file)).not.toThrow()
  })

  it('skips an entry that is not an object', () => {
    const file = fresh()
    file.data.tasks.push(null, 'text', [1])
    const out = splitReadable(file, [])
    expect(out.skipped).toBe(3)
    expect(out.file.data.tasks).toHaveLength(1)
  })

  it('keeps the first of two rows that share an id or a creation time and skips the later one (choice 1)', () => {
    const file = fresh()
    const first = file.data.notes[0]
    file.data.notes.push({ ...first, created_at: '2026-12-20T08:00:00.000Z' }) // same id
    file.data.notes.push({ ...first, id: 'other', title: 'later' }) // same created_at
    const out = splitReadable(file, [])
    expect(out.skipped).toBe(2)
    expect(out.file.data.notes.map((n) => n.id)).toEqual(file.data.notes.slice(0, 2).map((n) => n.id))
    expect(() => validateFile(out.file)).not.toThrow()
  })

  // Current behaviour, not yet decided by the user: the checks remember an id even when its row is bad,
  // so a good later row with the same id is skipped too.
  it('skips a good row whose id was already used by a bad earlier row', () => {
    const file = fresh()
    const good = file.data.notes[0]
    file.data.notes = [{ ...good, created_at: '2026-12-20T08:00:00.000Z', body: 7 }, good]
    const out = splitReadable(file, [])
    expect(out.file.data.notes).toEqual([])
    expect(out.skipped).toBe(2)
  })

  // A moved tick may land on a day the device habit already has a tick. Readers let the newest row win (habits.test.js).
  it('moves a tick even when the device habit may already have one that day', () => {
    const file = fresh()
    const bad = habit(2, { name: 'walk', start_date: 'nope' })
    file.data.habits.push(bad)
    file.data.habit_logs.push(tick(1, bad.id), tick(2, bad.id, { date: '2026-12-11' }))
    const out = splitReadable(file, [deviceHabit('walk')])
    const ids = out.file.data.habit_logs.filter((l) => l.habit_id === 'dddddddd-0000-4000-8000-000000000001')
    expect(ids).toHaveLength(2)
  })

  it('removes bad settings and keeps the rest (choice 2)', () => {
    const file = fresh()
    file.settings = { country: 5, currency: 'ZZZ' }
    const out = splitReadable(file, [])
    expect(out.file.settings).toBeUndefined()
    expect(out.settingsIgnored).toBe(true)
    expect(out.skipped).toBe(0)
    expect(() => validateFile(out.file)).not.toThrow()
  })

  it('drops a table the app does not have (choice 2)', () => {
    const file = fresh()
    file.data.extras = [{ a: 1 }]
    const out = splitReadable(file, [])
    expect('extras' in out.file.data).toBe(false)
    expect(() => validateFile(out.file)).not.toThrow()
  })

  it('skips a whole table that is not a list and counts its readable rows as zero (choice 3)', () => {
    const file = fresh()
    file.data.money = { oops: true }
    const out = splitReadable(file, [])
    expect(out.file.data.money).toEqual([])
    expect(out.skippedTables).toEqual(['money'])
    expect(() => validateFile(out.file)).not.toThrow()
  })

  it('treats a missing table as empty', () => {
    const file = fresh()
    delete file.data.categories
    const out = splitReadable(file, [])
    expect(out.file.data.categories).toEqual([])
    expect(() => validateFile(out.file)).not.toThrow()
  })

  it('does not change the input file', () => {
    const file = fresh()
    file.data.notes[0].body = 1
    const before = JSON.stringify(file)
    splitReadable(file, [])
    expect(JSON.stringify(file)).toBe(before)
  })

  describe('ticks of a skipped habit (choices 5, 6, 8)', () => {
    it('drops a tick whose habit was skipped and counts it as skipped', () => {
      const file = fresh()
      const bad = habit(2, { start_date: 'nope' })
      file.data.habits.push(bad)
      file.data.habit_logs.push(tick(1, bad.id))
      const out = splitReadable(file, [])
      expect(out.file.data.habit_logs).toHaveLength(1) // only the fixture tick
      expect(out.skipped).toBe(2) // the habit and its tick
      expect(() => validateFile(out.file)).not.toThrow()
    })

    it('keeps a tick whose habit is on the device (choice 5)', () => {
      const file = fresh()
      file.data.habit_logs.push(tick(1, 'dddddddd-0000-4000-8000-000000000001'))
      const out = splitReadable(file, [deviceHabit('walk')])
      expect(out.file.data.habit_logs).toHaveLength(2)
      expect(out.skipped).toBe(0)
    })

    it('keeps a tick whose habit is a deleted habit on the device (choice 5)', () => {
      const file = fresh()
      file.data.habit_logs.push(tick(1, 'dddddddd-0000-4000-8000-000000000001'))
      const out = splitReadable(file, [{ ...deviceHabit('walk'), deleted_at: '2026-12-02T00:00:00.000Z' }])
      expect(out.file.data.habit_logs).toHaveLength(2)
    })

    it('drops a tick whose habit is nowhere', () => {
      const file = fresh()
      file.data.habit_logs.push(tick(1, 'ffffffff-0000-4000-8000-00000000ffff'))
      const out = splitReadable(file, [])
      expect(out.file.data.habit_logs).toHaveLength(1)
      expect(out.skipped).toBe(1)
    })

    it('moves a tick to the device habit with the same name, ignoring capitals (choice 6, D67)', () => {
      const file = fresh()
      const bad = habit(2, { name: ' Walk ', start_date: 'nope' })
      file.data.habits.push(bad)
      file.data.habit_logs.push(tick(1, bad.id))
      const out = splitReadable(file, [deviceHabit('walk')])
      const moved = out.file.data.habit_logs.find((l) => l.id === tick(1, bad.id).id)
      expect(moved.habit_id).toBe('dddddddd-0000-4000-8000-000000000001')
      expect(out.skipped).toBe(1) // the habit only; the tick was restored
      expect(() => validateFile(out.file)).not.toThrow()
    })

    it('does not move a tick when the skipped habit\'s name was the broken field', () => {
      const file = fresh()
      const bad = habit(2, { name: 12 })
      file.data.habits.push(bad)
      file.data.habit_logs.push(tick(1, bad.id))
      const out = splitReadable(file, [deviceHabit('walk')])
      expect(out.file.data.habit_logs).toHaveLength(1)
      expect(out.skipped).toBe(2)
    })

    it('does not move a tick to a deleted device habit', () => {
      const file = fresh()
      const bad = habit(2, { name: 'walk', start_date: 'nope' })
      file.data.habits.push(bad)
      file.data.habit_logs.push(tick(1, bad.id))
      const out = splitReadable(file, [{ ...deviceHabit('walk'), deleted_at: '2026-12-02T00:00:00.000Z' }])
      expect(out.file.data.habit_logs).toHaveLength(1)
      expect(out.skipped).toBe(2)
    })

    it('keeps a tick of a kept habit even when the habit has the same name as a device habit', () => {
      const file = fresh()
      const out = splitReadable(file, [deviceHabit('GYM')])
      expect(out.file.data.habit_logs[0].habit_id).toBe(HABIT)
    })
  })

  it('counts kept rows across every table', () => {
    const file = fresh()
    file.data.tasks.push({ nope: 1 })
    const out = splitReadable(file, [])
    expect(out.kept).toBe(7)
    expect(out.skipped).toBe(1)
  })
})

// Goldfish review, 2026-12-23.
describe('splitReadable, habits and ticks (D72)', () => {
  const deviceRow = (id, name, created) => ({ id, name, created_at: created, deleted_at: null })
  it('skips a file habit whose id is a different habit on the device, and its ticks do not follow the id', () => {
    const file = fresh()
    const clash = habit(1, { id: 'h1', created_at: '2026-12-01T09:00:00.000Z', name: 'Run' })
    file.data.habits.push(clash)
    file.data.habit_logs.push(tick(1, 'h1'))
    const out = splitReadable(file, [deviceRow('h1', 'Swim', '2026-12-05T09:00:00.000Z')])
    expect(out.file.data.habits.map((h) => h.id)).not.toContain('h1')
    expect(out.file.data.habit_logs.map((l) => l.habit_id)).not.toContain('h1')
    expect(out.skipped).toBe(2)
  })
  it('skips the ticks of a clashing habit whose name is blank, they do not land on the device habit that owns the id', () => {
    const file = fresh()
    file.data.habits.push(habit(1, { id: 'h1', created_at: '2026-12-01T09:00:00.000Z', name: '' }))
    file.data.habit_logs.push(tick(1, 'h1'))
    const out = splitReadable(file, [deviceRow('h1', 'Swim', '2026-12-05T09:00:00.000Z')])
    expect(out.file.data.habit_logs.map((l) => l.habit_id)).not.toContain('h1')
    expect(out.skipped).toBe(2)
  })
  it('moves the ticks of such a habit to a live device habit with the same name', () => {
    const file = fresh()
    file.data.habits.push(habit(1, { id: 'h1', created_at: '2026-12-01T09:00:00.000Z', name: 'Run' }))
    file.data.habit_logs.push(tick(1, 'h1'))
    const out = splitReadable(file, [deviceRow('h1', 'Swim', '2026-12-05T09:00:00.000Z'), deviceRow('r', 'run', '2026-12-02T09:00:00.000Z')])
    expect(out.file.data.habit_logs.find((l) => l.id === tick(1, 'h1').id).habit_id).toBe('r')
  })
  it('moves the ticks of a skipped habit to a kept live habit of the same name in the same file', () => {
    const file = fresh()
    file.data.habits.push(habit(1, { name: 'Walk', end_date: 'nope' }), habit(2, { name: 'walk' }))
    file.data.habit_logs.push(tick(1, habit(1).id))
    const out = splitReadable(file, [])
    expect(out.file.data.habit_logs.find((l) => l.id === tick(1, 'x').id).habit_id).toBe(habit(2).id)
    expect(out.skipped).toBe(1) // the habit only
  })
})
