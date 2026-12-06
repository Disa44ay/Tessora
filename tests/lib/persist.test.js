import { beforeEach, describe, expect, it } from 'vitest'
import { checkPersistence, markWarningShown } from '../../src/lib/persist.js'

let data
const store = {
  get: async (key) => data.get(key),
  set: async (key, value) => void data.set(key, value),
}
beforeEach(() => {
  data = new Map()
})

describe('checkPersistence', () => {
  it('saves true and shows no warning when the browser says yes', async () => {
    const nav = { storage: { persist: async () => true } }
    expect(await checkPersistence(nav, store)).toEqual({ granted: true, showWarning: false })
    expect(data.get('persist_granted')).toBe(true)
  })

  it('saves false and shows the warning when the browser says no', async () => {
    const nav = { storage: { persist: async () => false } }
    expect(await checkPersistence(nav, store)).toEqual({ granted: false, showWarning: true })
    expect(data.get('persist_granted')).toBe(false)
  })

  it('does not throw when persist() rejects, and treats it as no', async () => {
    const nav = { storage: { persist: async () => { throw new Error('blocked') } } }
    expect(await checkPersistence(nav, store)).toEqual({ granted: false, showWarning: true })
    expect(data.get('persist_granted')).toBe(false)
  })

  it('does not throw when the storage API is missing, and treats it as no', async () => {
    expect(await checkPersistence({}, store)).toEqual({ granted: false, showWarning: true })
    expect(await checkPersistence(undefined, store)).toEqual({ granted: false, showWarning: true })
    expect(data.get('persist_granted')).toBe(false)
  })

  it('shows the warning only until it is marked as shown', async () => {
    const nav = { storage: { persist: async () => false } }
    expect((await checkPersistence(nav, store)).showWarning).toBe(true)
    await markWarningShown(store)
    expect((await checkPersistence(nav, store)).showWarning).toBe(false)
  })

  it('checks again on every launch and records a later yes', async () => {
    await checkPersistence({ storage: { persist: async () => false } }, store)
    await checkPersistence({ storage: { persist: async () => true } }, store)
    expect(data.get('persist_granted')).toBe(true)
  })
})
