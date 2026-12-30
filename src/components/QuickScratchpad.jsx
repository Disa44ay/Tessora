import { useState } from 'preact/hooks'
import { addNote } from '../controllers/notes.js'
import { noteMessage } from '../lib/messages.js'
import { useOneAtATime } from './useOneAtATime.js'
import { useUnsavedGuard } from './useUnsavedGuard.js'

// D78, D80, D82, mockup 02: a quiet writing card on Today. Save to Notes stores the text as a note with no title,
// with the Notes screen's own add code and messages. Typed text holds the update banner back, and a draft is dropped
// when Today is left (the card unmounts).
export function QuickScratchpad({ show, onChanged }) {
  const [text, setText] = useState('')
  const once = useOneAtATime()
  useUnsavedGuard('today-scratchpad', Boolean(text))

  async function save() {
    const result = await addNote({ title: '', body: text })
    show(noteMessage(result, 'add'))
    if (result.status !== 'saved') return // a rejected save keeps what was typed
    setText('')
    onChanged()
  }

  return (
    <article className="card scratchpad-card">
      <h3 id="scratchpad-title">Quick Scratchpad</h3>
      <form onSubmit={(e) => e.preventDefault()}>
        <textarea className="lined" aria-labelledby="scratchpad-title" placeholder="What would make today feel complete?" value={text} onInput={(e) => setText(e.target.value)} />
        <button type="button" onClick={once(save)}>
          Save to Notes
        </button>
      </form>
    </article>
  )
}
