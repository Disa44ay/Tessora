import { useEffect, useState } from 'preact/hooks'
import { exportBackup, recoverFromFile, recoverFromFolder, restoreFromSnapshot, startFromFile, startFromFolder } from '../controllers/actions.js'
import { listSnapshots } from '../controllers/snapshot.js'
import { loadUsage } from '../controllers/usage.js'
import { CountryPicker } from '../components/CountryPicker.jsx'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { ReconnectButton } from '../components/ReconnectButton.jsx'
import { localDate } from '../lib/date.js'
import { RECOVER_BUTTON, RECOVER_CONFIRM, storageLine, usageLine } from '../lib/messages.js'
import { GATE_GOAL } from '../lib/usage.js'
import { getMeta } from '../models/meta.js'

// Everything the user sets or keeps safe lives here: country, backups, storage and usage (Task 9, user 2026-12-13).
export function SettingsPage({ country, onSaved, needsReconnect, onReconnect, onExported, show }) {
  const [snapshots, setSnapshots] = useState([])
  const [granted, setGranted] = useState(undefined)
  const [usage, setUsage] = useState(null)
  const [recoverable, setRecoverable] = useState(false)
  const refresh = () => listSnapshots().then(setSnapshots)
  useEffect(() => {
    refresh()
    getMeta('persist_granted').then(setGranted)
    getMeta('damaged_recoverable').then((v) => setRecoverable(Boolean(v)))
    loadUsage(localDate(new Date())).then(setUsage)
  }, [])

  async function exportNow() {
    show((await exportBackup()).message)
    onExported()
  }

  async function importFromPicker(event) {
    const file = event.target.files[0]
    if (!file) return
    const text = await file.text()
    let result = await startFromFile(text)
    if (result.recoverable && confirm(RECOVER_CONFIRM)) result = await recoverFromFile(text) // D72: only when the user agrees
    show(result.message)
    getMeta('damaged_recoverable').then((v) => setRecoverable(Boolean(v)))
    event.target.value = '' // so choosing the same file again still triggers
    refresh()
  }

  // D72: "Choose Folder" and the button below work on the damaged file kept in the folder.
  async function chooseFolder() {
    let result = await startFromFolder()
    if (result.recoverable && confirm(RECOVER_CONFIRM)) result = await recoverFromFolder()
    onReconnect(result) // shows the message, and the Reconnect button when the folder permission has lapsed
    getMeta('damaged_recoverable').then((v) => setRecoverable(Boolean(v)))
  }

  async function recoverNow() {
    if (!confirm(RECOVER_CONFIRM)) return
    onReconnect(await recoverFromFolder()) // a lapsed folder permission (D57) now offers Reconnect Folder instead of a bare message
    getMeta('damaged_recoverable').then((v) => setRecoverable(Boolean(v)))
  }

  async function restore(id) {
    if (!confirm(`Replace everything with the copy from ${id}? Your current data is saved first.`)) return
    show((await restoreFromSnapshot(id)).message)
    refresh()
  }

  return (
    <section>
      <h2>Settings</h2>
      <div className="grid2">
        <CountryPicker current={country} onSaved={onSaved} show={show} />
        <div className="card">
          <h3>Backup</h3>
          <div className="actions">
            <button onClick={exportNow}>Export</button>
            {globalThis.showDirectoryPicker && <button onClick={chooseFolder}>Choose Folder</button>}
            {recoverable && <button onClick={recoverNow}>{RECOVER_BUTTON}</button>}
            {needsReconnect && <ReconnectButton onResult={onReconnect} />}
          </div>
          <label>
            Import File <input type="file" accept=".json,application/json" onChange={importFromPicker} />
          </label>
          <FolderPromptHint />
        </div>
        <div className="card">
          <h3>Copies from the last 7 days</h3>
          <ul>
            {snapshots.map(({ id }) => (
              <li key={id}>
                {id} <button onClick={() => restore(id)}>Restore</button>
              </li>
            ))}
          </ul>
        </div>
        <div className="card">
          <h3>Storage</h3>
          <p>{storageLine(granted)}</p>
          <h3>Usage</h3>
          {usage && <p>{usageLine(usage, GATE_GOAL)}</p>}
        </div>
      </div>
    </section>
  )
}
