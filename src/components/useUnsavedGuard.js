import { useEffect } from 'preact/hooks'
import { unsaved } from '../lib/unsaved.js'

// Holds the update banner back while a form differs from its starting values (D82), and lets go
// when it is saved or cancelled and when its screen is left. Each form passes its own id, so two forms never clear each other.
export function useUnsavedGuard(id, dirty) {
  useEffect(() => {
    if (dirty) unsaved.mark(id)
    else unsaved.clear(id)
  }, [id, dirty])
  useEffect(() => () => unsaved.clear(id), [id])
}
