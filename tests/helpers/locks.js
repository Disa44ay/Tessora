// A stand-in for navigator.locks that behaves like the real one where it matters: one holder per name, the others wait.
// A wait longer than a moment means the code asked for a lock it already holds, which hangs for ever in a browser, so it fails here instead.
export function fakeLocks({ waitLimit = 400 } = {}) {
  const tails = new Map()
  const held = new Set()
  return {
    held: (name) => held.has(name),
    request: async (name, run) => {
      const before = tails.get(name) ?? Promise.resolve()
      let release
      tails.set(name, new Promise((r) => (release = r)))
      let timer
      const waited = await Promise.race([before.then(() => 'turn'), new Promise((r) => (timer = setTimeout(() => r('stuck'), waitLimit)))])
      clearTimeout(timer)
      if (waited === 'stuck') {
        release()
        throw new Error(`Lock "${name}" was never released: it was probably taken again inside itself`)
      }
      held.add(name)
      try {
        return await run()
      } finally {
        held.delete(name)
        release()
      }
    },
  }
}
