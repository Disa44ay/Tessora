import { createContext } from 'preact'
import { useContext, useEffect, useRef, useState } from 'preact/hooks'
import { useUnsavedGuard } from './useUnsavedGuard.js'

// The newest message, so a box that covers the status bar can show it too.
export const MessageContext = createContext('')

// The floating box every Edit opens (user, 2026-12-26): a native modal <dialog>, so focus stays inside it and Escape works.
// Closing it with a changed field asks "Discard changes?" first; closing it untouched does not.
// children is a function that gets the close function, so a form's Cancel button asks the same question.
// Messages show in the status bar, which a modal covers, so the box repeats the newest one itself.
export function EditDialog({ title, show, onClose, children }) {
  const message = useContext(MessageContext)
  const box = useRef(null)
  const [changed, setChanged] = useState(false)
  useUnsavedGuard('edit-dialog', changed) // the same flag that asks "Discard changes?", so the banner and the prompt agree

  useEffect(() => {
    show('') // an older message belongs to an older action, so the box starts empty
    box.current.showModal()
    box.current.focus() // D77: the box takes focus itself, so a phone does not raise the keyboard over Save
    // D79: a phone keyboard shrinks the visible area, not the page. While it is smaller than the page, fit the box inside it (it scrolls), so Save stays reachable.
    const vv = window.visualViewport
    function fit() {
      const d = box.current
      if (!d) return
      const shrunk = vv && vv.height < window.innerHeight - 1
      d.style.top = shrunk ? `${vv.offsetTop}px` : ''
      d.style.bottom = shrunk ? `${window.innerHeight - vv.offsetTop - vv.height}px` : ''
      d.style.maxHeight = shrunk ? `${vv.height - 16}px` : ''
    }
    if (vv) {
      vv.addEventListener('resize', fit)
      vv.addEventListener('scroll', fit)
    }
    return () => {
      if (vv) {
        vv.removeEventListener('resize', fit)
        vv.removeEventListener('scroll', fit)
      }
      box.current?.close()
    }
  }, [])

  function close() {
    if (changed && !confirm('Discard changes?')) return
    onClose()
  }

  return (
    <dialog
      ref={box}
      tabIndex={-1}
      aria-labelledby="edit-title"
      onInput={() => setChanged(true)}
      onMouseDown={(e) => {
        // A button that takes the focus makes Chrome on Android scroll the box back to the typed field, so the tap misses the button.
        if (e.target.closest('button')) e.preventDefault()
      }}
      onCancel={(e) => {
        e.preventDefault() // Escape: ask first when something was typed
        close()
      }}
      onClick={(e) => {
        if (e.target === box.current) close() // a tap on the dimmed area behind the box (the box has no padding of its own, so its edge is not this)
      }}
    >
      <div className="dialog-body">
        <h3 id="edit-title">{title}</h3>
        <p className="dialog-message" aria-live="polite">
          {message}
        </p>
        {children(close)}
      </div>
    </dialog>
  )
}
