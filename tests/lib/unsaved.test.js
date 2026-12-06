import { beforeEach, describe, expect, it } from 'vitest'
import { createUnsaved } from '../../src/lib/unsaved.js'

let unsaved
beforeEach(() => {
  unsaved = createUnsaved()
})

describe('unsaved input flag', () => {
  it('allows a reload when nothing is unsaved', () => {
    expect(unsaved.canReload()).toBe(true)
  })

  it('blocks a reload while something is unsaved', () => {
    unsaved.mark('money-form')
    expect(unsaved.canReload()).toBe(false)
  })

  it('allows a reload again once everything is saved', () => {
    unsaved.mark('money-form')
    unsaved.mark('note-form')
    unsaved.clear('money-form')
    expect(unsaved.canReload()).toBe(false)
    unsaved.clear('note-form')
    expect(unsaved.canReload()).toBe(true)
  })

  it('marking the same form twice needs only one clear', () => {
    unsaved.mark('money-form')
    unsaved.mark('money-form')
    unsaved.clear('money-form')
    expect(unsaved.canReload()).toBe(true)
  })

  it('ignores clearing a form that was never marked', () => {
    unsaved.clear('nothing')
    expect(unsaved.canReload()).toBe(true)
  })
})
