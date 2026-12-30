import { useLayoutEffect } from 'preact/hooks'
import { unsaved } from '../lib/unsaved.js'

// Holds the update banner back, and makes leaving the screen ask first, while a form differs from its starting values (D82, D98). It lets go
// when it is saved or cancelled and when its screen is left. Each form passes its own id, so two forms never clear each other.
export function useUnsavedGuard(id, dirty) {
  // Layout effects run with the screen update, so a tap right after a save never asks about text that is already saved.
  useLayoutEffect(() => {
    if (dirty) unsaved.mark(id)
    else unsaved.clear(id)
  }, [id, dirty])
  useLayoutEffect(() => () => unsaved.clear(id), [id])
}
