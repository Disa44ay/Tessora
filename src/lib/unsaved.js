// Tracks forms with input that is not saved yet, so an app update never reloads the page over it.
export function createUnsaved() {
  const open = new Set()
  return {
    mark: (id) => void open.add(id),
    clear: (id) => void open.delete(id),
    canReload: () => open.size === 0,
  }
}

export const unsaved = createUnsaved()
