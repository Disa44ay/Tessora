import { afterEach, describe, expect, it, vi } from 'vitest'
import { BUSY, underBackupLockOrBusy } from '../../src/lib/backup-lock.js'

// D74 (user, 2026-12-24): a busy answer comes only from another tab. A hand-made lock manager lets a test choose what the lookup says.
const NAME = 'tessora-backup'
function locksSaying(replies, { ownId = 'tab-own' } = {}) {
  const asked = []
  let lookups = 0
  return {
    asked,
    lookups: () => lookups,
    query: async () => {
      const reply = replies[Math.min(lookups++, replies.length - 1)]
      return { held: reply.map((lock) => ({ name: lock.name, clientId: lock.clientId })), pending: [] }
    },
    request: async (name, optionsOrRun, maybeRun) => {
      asked.push(name)
      const run = maybeRun ?? optionsOrRun
      if (name.startsWith(`${NAME}-probe`)) {
        // the probe lock is free and is held by this tab, so a lookup made inside it lists it with this tab's id
        const saved = replies.slice()
        replies.splice(0, replies.length, [{ name, clientId: ownId }])
        lookups = 0
        try {
          return await run({ name })
        } finally {
          replies.splice(0, replies.length, ...saved)
          lookups = 0
        }
      }
      return run(maybeRun ? {} : undefined)
    },
  }
}

afterEach(() => vi.unstubAllGlobals())

describe('the lookup of who holds the backup lock', () => {
  it('runs the action when the lookup lists this tab’s own grant that its holder bookkeeping has not caught up with yet', async () => {
    vi.stubGlobal('navigator', { locks: locksSaying([[{ name: NAME, clientId: 'tab-own' }], []]) })
    const action = vi.fn(async () => 'ran')
    expect(await underBackupLockOrBusy(action)).toBe('ran')
    expect(action).toHaveBeenCalledTimes(1)
  })

  it('says busy at once when the lookup lists the lock under another tab’s id', async () => {
    const locks = locksSaying([[{ name: NAME, clientId: 'tab-other' }]])
    vi.stubGlobal('navigator', { locks })
    const action = vi.fn(async () => 'ran')
    expect(await underBackupLockOrBusy(action)).toBe(BUSY)
    expect(action).not.toHaveBeenCalled()
  })

  it('does not hang when the lookup keeps listing this tab’s own id: it gives up with busy', async () => {
    vi.stubGlobal('navigator', { locks: locksSaying([[{ name: NAME, clientId: 'tab-own' }]]) })
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe(BUSY)
  })

  it('keeps answering busy when the lookup has no client ids', async () => {
    vi.stubGlobal('navigator', { locks: locksSaying([[{ name: NAME }]], { ownId: undefined }) })
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe(BUSY)
  })

  it('runs the action when the browser has no lock lookup and the lock is free', async () => {
    const locks = locksSaying([[{ name: NAME, clientId: 'tab-own' }]])
    locks.query = undefined
    vi.stubGlobal('navigator', { locks })
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe('ran') // nothing is known to be held, so the free-lock request runs the action
  })
})
