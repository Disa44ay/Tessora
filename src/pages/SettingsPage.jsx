import { useEffect, useState } from 'preact/hooks'
import { exportBackup, restoreFromSnapshot, startFromFile, startFromFolder } from '../controllers/actions.js'
import { listSnapshots } from '../controllers/snapshot.js'
import { loadUsage } from '../controllers/usage.js'
import { CountryPicker } from '../components/CountryPicker.jsx'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { ReconnectButton } from '../components/ReconnectButton.jsx'
import { localDate } from '../lib/date.js'
import { storageLine, usageLine } from '../lib/messages.js'
import { GATE_GOAL } from '../lib/usage.js'
import { getMeta } from '../models/meta.js'

// Everything the user sets or keeps safe lives here: country, backups, storage and usage (Task 9, user 2026-12-13).
export function SettingsPage({ country, onSaved, needsReconnect, onReconnect, onExported, show }) {
  const [snapshots, setSnapshots] = useState([])
  const [granted, setGranted] = useState(undefined)
  const [usage, setUsage] = useState(null)
  const refresh = () => listSnapshots().then(setSnapshots)
  useEffect(() => {
    refresh()
    getMeta('persist_granted').then(setGranted)
    loadUsage(localDate(new Date())).then(setUsage)
  }, [])

  async function exportNow() {
    show((await exportBackup()).message)
    onExported()
  }

  async function importFromPicker(event) {
    const file = event.target.files[0]
    if (!file) return
    show((await startFromFile(await file.text())).message)
    event.target.value = '' // so choosing the same file again still triggers
    refresh()
  }

  async function restore(id) {
    if (!confirm(`Replace everything with the copy from ${id}? Your current data is saved first.`)) return
    show((await restoreFromSnapshot(id)).message)
    refresh()
  }

  return (
    <section>
      <h2>Settings</h2>
      <CountryPicker current={country} onSaved={onSaved} show={show} />
      <h3>Backup</h3>
      <button onClick={exportNow}>Export</button>
      <label>
        Import File <input type="file" accept=".json,application/json" onChange={importFromPicker} />
      </label>
      {globalThis.showDirectoryPicker && <button onClick={async () => show((await startFromFolder()).message)}>Choose Folder</button>}
      <FolderPromptHint />
      {needsReconnect && <ReconnectButton onResult={onReconnect} />}
      <h4>Copies from the last 7 days</h4>
      <ul>
        {snapshots.map(({ id }) => (
          <li key={id}>
            {id} <button onClick={() => restore(id)}>Restore</button>
          </li>
        ))}
      </ul>
      <h3>Storage</h3>
      <p>{storageLine(granted)}</p>
      <h3>Usage</h3>
      {usage && <p>{usageLine(usage, GATE_GOAL)}</p>}
    </section>
  )
}
