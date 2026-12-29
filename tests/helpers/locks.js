// A stand-in for navigator.locks that behaves like the real one where it matters: one holder per name, the others wait.
// A wait longer than a moment means the code asked for a lock it already holds, which hangs for ever in a browser, so it fails here instead.
export function fakeLocks({ waitLimit = 400, slowQuery = false } = {}) {
  const tails = new Map()
  const held = new Set()
  const taken = new Map() // holders and waiters, counted at once when asked, so "is it free" is answered right
  return {
    held: (name) => held.has(name),
    // like the real one, the answer can come after a grant that happened meanwhile (slowQuery)
    query: async () => {
      if (slowQuery) await new Promise((r) => setTimeout(r, 0))
      return { held: [...held].map((name) => ({ name })), pending: [] }
    },
    request: async (name, optionsOrRun, maybeRun) => {
      const run = maybeRun ?? optionsOrRun
      if (maybeRun && optionsOrRun.ifAvailable && (taken.get(name) ?? 0) > 0) return run(null) // like the real one: taken by someone, so the answer is no lock
      taken.set(name, (taken.get(name) ?? 0) + 1)
      const before = tails.get(name) ?? Promise.resolve()
      let release
      tails.set(name, new Promise((r) => (release = r)))
      let timer
      const waited = await Promise.race([before.then(() => 'turn'), new Promise((r) => (timer = setTimeout(() => r('stuck'), waitLimit)))])
      clearTimeout(timer)
      if (waited === 'stuck') {
        taken.set(name, taken.get(name) - 1)
        release()
        throw new Error(`Lock "${name}" was never released: it was probably taken again inside itself`)
      }
      held.add(name)
      try {
        return await run(maybeRun ? {} : undefined)
      } finally {
        held.delete(name)
        taken.set(name, taken.get(name) - 1)
        release()
      }
    },
  }
}
