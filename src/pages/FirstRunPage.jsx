import { useState } from 'preact/hooks'
import { recoverFromFile, recoverFromFolder, startFromFile, startFromFolder } from '../controllers/actions.js'
import { saveCountry } from '../controllers/settings.js'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { WelcomeArt } from '../components/WelcomeArt.jsx'
import { CURRENCIES } from '../lib/currencies.js'
import { RECOVER_CONFIRM, settingsMessage } from '../lib/messages.js'

// D36, D77 (mockup 01): Start Fresh takes the country and Get Started in one step, or Restore Data takes a backup file,
// and a folder where the browser can pick one.
export function FirstRunPage({ onDone, show }) {
  const canPickFolder = Boolean(globalThis.showDirectoryPicker)
  const [choice, setChoice] = useState('')

  async function getStarted(event) {
    event.preventDefault()
    const result = await saveCountry(choice)
    show(settingsMessage(result))
    if (result.status !== 'rejected') onDone()
  }

  async function fromFolder() {
    let result = await startFromFolder()
    if (result.recoverable && confirm(RECOVER_CONFIRM)) result = await recoverFromFolder() // D72: only when the user agrees
    show(result.message)
    if (['saved', 'nothing', 'damaged', 'recovered'].includes(result.status)) onDone()
  }

  async function fromFile(event) {
    const file = event.target.files[0]
    if (!file) return
    const text = await file.text()
    let result = await startFromFile(text)
    if (result.recoverable && confirm(RECOVER_CONFIRM)) result = await recoverFromFile(text)
    show(result.message)
    if (['imported', 'recovered'].includes(result.status)) onDone()
  }

  return (
    <section className="welcome">
      <h2 className="sr-only">Welcome</h2>
      <div className="welcome-hero">
        <p className="hero-title">Tessora</p>
        <p className="hero-tagline">A quiet, local-first companion for your habits, money, to-dos, and notes.</p>
        <WelcomeArt />
        <p className="hero-note">No accounts. No cloud. No tracking. Everything stays privately on your device.</p>
      </div>
      <div className="welcome-cards">
        <form className="card" onSubmit={getStarted}>
          <h3>Start Fresh</h3>
          <label>
            Region &amp; Currency
            <select value={choice} onChange={(e) => setChoice(e.target.value)}>
              <option value="">Choose a country</option>
              {CURRENCIES.map((c) => (
                <option key={c.country} value={c.country}>
                  {c.country} ({c.code})
                </option>
              ))}
            </select>
          </label>
          <button type="submit">Get Started</button>
          <p className="helper">Sets your default currency. Change anytime in Settings.</p>
        </form>
        <div className="card">
          <h3>Restore Data</h3>
          <label className="file-button">
            Choose Backup File <input type="file" accept=".json,application/json" onChange={fromFile} />
          </label>
          {canPickFolder && (
            <div className="actions">
              <button onClick={fromFolder}>Choose Folder</button>
            </div>
          )}
          {canPickFolder && <FolderPromptHint />}
        </div>
      </div>
    </section>
  )
}
