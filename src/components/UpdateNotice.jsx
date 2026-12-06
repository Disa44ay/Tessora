import { useState } from 'preact/hooks'
import { unsaved } from '../lib/unsaved.js'

// Shown when a new version is ready. Never reloads over input that is not saved yet.
export function UpdateNotice({ onUpdate }) {
  const [blocked, setBlocked] = useState(false)

  function update() {
    if (!unsaved.canReload()) {
      setBlocked(true)
      return
    }
    onUpdate()
  }

  return (
    <div role="status">
      <p>A new version is available.</p>
      <button type="button" onClick={update}>Update</button>
      {blocked && <p>Save first, then update.</p>}
    </div>
  )
}
