import { useEffect, useState } from 'preact/hooks'
import { exportBackup, restoreFromSnapshot, startFromFile, startFromFolder } from '../controllers/actions.js'
import { reconnectFolder } from '../controllers/folder.js'
import { listSnapshots } from '../controllers/snapshot.js'

export function BackupPage({ needsReconnect, onExported, onBack, show }) {
  const [snapshots, setSnapshots] = useState([])
  const refresh = () => listSnapshots().then(setSnapshots)
  useEffect(() => {
    refresh()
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
  }

  async function restore(id) {
    if (!confirm(`Replace everything with the copy from ${id}? Your current data is saved first.`)) return
    show((await restoreFromSnapshot(id)).message)
    refresh()
  }

  return (
    <section>
      <h2>Backup</h2>
      <button onClick={onBack}>Back</button>
      <button onClick={exportNow}>Export</button>
      <label>
        Import file <input type="file" accept=".json,application/json" onChange={importFromPicker} />
      </label>
      {globalThis.showDirectoryPicker && <button onClick={async () => show((await startFromFolder()).message)}>Choose folder</button>}
      {needsReconnect && <button onClick={async () => show((await reconnectFolder()).message)}>Reconnect folder</button>}
      <h3>Copies from the last 7 days</h3>
      <ul>
        {snapshots.map(({ id }) => (
          <li key={id}>
            {id} <button onClick={() => restore(id)}>Restore</button>
          </li>
        ))}
      </ul>
    </section>
  )
}
