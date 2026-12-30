import { useRef } from 'preact/hooks'

// Wraps a form's save so a second tap is ignored while the first is still saving; without it both save the same entry.
export function useOneAtATime() {
  const busy = useRef(false)
  return (save) =>
    async (...args) => {
      if (busy.current) return
      busy.current = true
      try {
        return await save(...args)
      } finally {
        busy.current = false
      }
    }
}
