// One tab at a time may read or write the backup folder or replace the data. Without browser locks the action just runs.
// A lock cannot be taken again inside itself: code that runs under it calls the unlocked function, never this one.
const NAME = 'tessora-backup'

// Answer 1 (user, 2026-12-24): the wording was proposed first and approved.
export const BUSY_MESSAGE = 'Another Tessora tab is saving. Try again in a moment.'
export const BUSY = Symbol('busy')
const DENIED = Symbol('denied')

// The work of this tab that holds the lock right now (granted, not just asked for).
const ownHolds = new Set()
const holding = (action) => async () => {
  const run = (async () => action())()
  ownHolds.add(run)
  try {
    return await run
  } finally {
    ownHolds.delete(run)
  }
}

export const underBackupLock = (action) => {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request(NAME, holding(action)) : action()
}

// This tab's own id in the lock lookup, found once by holding a lock nobody else asks for. null when the browser does not say.
let ownId
const ownClientId = async (locks) => {
  if (ownId !== undefined) return ownId
  const probe = `${NAME}-probe-${Math.random().toString(36).slice(2)}`
  try {
    ownId = await locks.request(probe, async () => (await locks.query()).held.find((lock) => lock.name === probe)?.clientId ?? null)
  } catch {
    ownId = null
  }
  return ownId
}

// For a tap that should not sit waiting: when another tab holds the lock the answer is BUSY (D74). Nothing waits for a lock that
// is only asked for, because behind a stuck tab that wait would never end. This tab's own work that holds it is waited for,
// then looked at again. No browser locks (answer 2): the action just runs, silently.
export const underBackupLockOrBusy = async (action) => {
  const locks = globalThis.navigator?.locks
  if (!locks) return action()
  for (let denied = 0; denied < 50; ) {
    if (ownHolds.size) {
      await Promise.allSettled([...ownHolds])
      continue
    }
    const held = (await locks.query?.())?.held ?? []
    if (ownHolds.size) continue // this tab's own queued save was granted during the lookup, so the answer may be about it
    const lock = held.find((one) => one.name === NAME)
    const probed = ownId !== undefined
    const own = lock && lock.clientId ? await ownClientId(locks) : null
    if (lock && !probed && own) continue // finding the id took time, so the lookup above may be stale: look again (the id is known now, so this happens once)
    if (lock && (!lock.clientId || lock.clientId !== own)) return BUSY // none of this tab's work runs, so it is another tab's
    if (lock) {
      denied++ // listed under this tab's own id before its bookkeeping caught up: look again shortly, and give up with busy after the same tries
      await new Promise((resolve) => setTimeout(resolve, 10))
      continue
    }
    const out = await locks.request(NAME, { ifAvailable: true }, (lock) => (lock ? holding(action)() : DENIED))
    if (out !== DENIED) return out
    denied++ // nothing is held yet but a request is ahead: a grant is on its way, so look again shortly
    await new Promise((resolve) => setTimeout(resolve, 10))
  }
  return BUSY
}
