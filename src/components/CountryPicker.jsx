import { useState } from 'preact/hooks'
import { saveCountry } from '../controllers/settings.js'
import { CURRENCIES } from '../lib/currencies.js'
import { settingsMessage } from '../lib/messages.js'

// F21: "Where are you from?" when the app has no country yet, and the Region & Currency card in Settings. `current` is the saved country or null.
export function CountryPicker({ current, onSaved, show, inSettings = false }) {
  const [choice, setChoice] = useState(current ?? '')

  async function save(event) {
    event.preventDefault()
    const result = await saveCountry(choice)
    show(settingsMessage(result))
    if (result.status !== 'rejected') onSaved(result)
  }

  return (
    <form onSubmit={save}>
      {inSettings && <h3>Region &amp; Currency</h3>}
      <label>
        {inSettings ? 'Country / Default Currency' : 'Where are you from?'}{' '}
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose a country</option>
          {CURRENCIES.map((c) => (
            <option key={c.country} value={c.country}>
              {c.country} ({c.code})
            </option>
          ))}
        </select>
      </label>
      {inSettings && <p className="meta only-wide">Applies to new money entries only. Existing entries keep their currency.</p>}
      <button type="submit">Save</button>
    </form>
  )
}
