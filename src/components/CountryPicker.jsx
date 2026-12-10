import { useState } from 'preact/hooks'
import { saveCountry } from '../controllers/settings.js'
import { CURRENCIES } from '../lib/currencies.js'
import { settingsMessage } from '../lib/messages.js'

// F21: "Where are you from?" on first run, and the same picker in Settings. `current` is the saved country or null.
export function CountryPicker({ current, onSaved, show }) {
  const [choice, setChoice] = useState(current ?? '')

  async function save(event) {
    event.preventDefault()
    const result = await saveCountry(choice)
    show(settingsMessage(result))
    if (result.status !== 'rejected') onSaved(result)
  }

  return (
    <form onSubmit={save}>
      <label>
        Where are you from?{' '}
        <select value={choice} onChange={(e) => setChoice(e.target.value)}>
          <option value="">Choose a country</option>
          {CURRENCIES.map((c) => (
            <option key={c.country} value={c.country}>
              {c.country} ({c.code})
            </option>
          ))}
        </select>
      </label>
      <button type="submit">Save</button>
    </form>
  )
}
