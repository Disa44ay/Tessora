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

// D74 (user, 2026-12-24): the first lookup of this tab's own id takes time, so the answer is looked up again afterwards.
describe('the first lookup of this tab’s own id', () => {
  const fresh = async () => {
    vi.resetModules()
    return import('../../src/lib/backup-lock.js')
  }
  // The lookup before the probe lists another tab's lock; the probe takes time; by the time it is done the lock has changed hands.
  const slowProbe = (afterProbe) => {
    let probed = false
    let probeName
    return {
      query: async () => ({ held: probeName && !probed ? [{ name: probeName, clientId: 'tab-own' }] : probed ? afterProbe : [{ name: NAME, clientId: 'tab-other' }], pending: [] }),
      request: async (name, optionsOrRun, maybeRun) => {
        const run = maybeRun ?? optionsOrRun
        if (!name.startsWith(`${NAME}-probe`)) return run(maybeRun ? {} : undefined)
        await new Promise((resolve) => setTimeout(resolve, 20))
        probeName = name
        try {
          return await run({ name })
        } finally {
          probed = true
        }
      },
    }
  }

  it('does not answer busy from a lookup made before the probe when the other tab let go meanwhile', async () => {
    const { underBackupLockOrBusy } = await fresh()
    vi.stubGlobal('navigator', { locks: slowProbe([]) })
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe('ran')
  })

  it('runs the action when this tab’s own queued save is granted while the id is being found', async () => {
    const { underBackupLock, underBackupLockOrBusy } = await fresh()
    const locks = slowProbe([])
    const request = locks.request
    // a lock that the tab itself asks for and holds for a while, started just as the probe begins
    locks.request = async (name, optionsOrRun, maybeRun) => {
      if (name.startsWith(`${NAME}-probe`)) underBackupLock(() => new Promise((resolve) => setTimeout(resolve, 30)))
      return request(name, optionsOrRun, maybeRun)
    }
    vi.stubGlobal('navigator', { locks })
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe('ran')
  })

  it('answers busy at once when finding its own id fails and the lock is listed with an id', async () => {
    const { underBackupLockOrBusy, BUSY: busy } = await fresh()
    const locks = {
      query: async () => ({ held: [{ name: NAME, clientId: 'tab-other' }], pending: [] }),
      request: async (name, optionsOrRun, maybeRun) => {
        if (name.startsWith(`${NAME}-probe`)) throw new Error('document not fully active')
        return (maybeRun ?? optionsOrRun)(maybeRun ? {} : undefined)
      },
    }
    vi.stubGlobal('navigator', { locks })
    const started = Date.now()
    expect(await underBackupLockOrBusy(vi.fn(async () => 'ran'))).toBe(busy)
    expect(Date.now() - started).toBeLessThan(300)
  })
})
