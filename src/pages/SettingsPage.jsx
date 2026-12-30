import { useEffect, useState } from 'preact/hooks'
import { exportBackup, recoverFromFile, recoverFromFolder, restoreFromSnapshot, startFromFile, startFromFolder } from '../controllers/actions.js'
import { listSnapshots } from '../controllers/snapshot.js'
import { loadUsage } from '../controllers/usage.js'
import { CountryPicker } from '../components/CountryPicker.jsx'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { ReconnectButton } from '../components/ReconnectButton.jsx'
import { ShieldArt } from '../components/ShieldArt.jsx'
import { copyTitle, fullDate, localDate } from '../lib/date.js'
import { RECOVER_BUTTON, RECOVER_CONFIRM, SETTINGS_STATUS, storageLine, usageLine } from '../lib/messages.js'
import { GATE_GOAL } from '../lib/usage.js'
import { getMeta } from '../models/meta.js'

// Everything the user sets or keeps safe lives here: country, backups, storage and usage (Task 9, user 2026-12-13).
export function SettingsPage({ country, onSaved, needsReconnect, onReconnect, lastExportAt, onExported, show, onStatus = () => {} }) {
  const [snapshots, setSnapshots] = useState([])
  const [granted, setGranted] = useState(undefined)
  const [usage, setUsage] = useState(null)
  const [recoverable, setRecoverable] = useState(false)
  const today = localDate(new Date())
  const refresh = () => listSnapshots().then(setSnapshots)
  useEffect(() => {
    refresh()
    getMeta('persist_granted').then(setGranted)
    getMeta('damaged_recoverable').then((v) => setRecoverable(Boolean(v)))
    loadUsage(today).then(setUsage)
    onStatus(SETTINGS_STATUS)
    return () => onStatus('')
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

  async function restore(id, day) {
    if (!confirm(`Replace everything with the copy from ${day}? Your current data is saved first.`)) return
    show((await restoreFromSnapshot(id)).message)
    refresh()
  }

  return (
    <section>
      <h2>Settings</h2>
      <p className="subtitle only-wide">Region, backups, daily snapshots, and device health</p>
      <div className="grid2">
        <div className="stack">
          <CountryPicker current={country} onSaved={onSaved} show={show} inSettings />
          <div className="card list-card">
            <h3>
              Backup &amp; <span className="only-wide">Restore</span>
              <span className="only-narrow">Export</span>
            </h3>
            <p className="meta">{lastExportAt ? `Last exported: ${fullDate(new Date(lastExportAt))}` : 'Not exported yet'}</p>
            <div className="actions">
              <button className="prominent" onClick={exportNow}>Export JSON Backup</button>
              <label className="file-button">
                Import JSON Backup <input type="file" accept=".json,application/json" onChange={importFromPicker} />
              </label>
            </div>
            {globalThis.showDirectoryPicker && (
              <>
                <h4>Storage Folder</h4>
                <div className="actions">
                  <button onClick={chooseFolder}>Choose Folder</button>
                  {recoverable && <button onClick={recoverNow}>{RECOVER_BUTTON}</button>}
                  {needsReconnect && <ReconnectButton onResult={onReconnect} />}
                </div>
              </>
            )}
            <FolderPromptHint />
          </div>
        </div>
        <div className="stack">
          <div className="card list-card">
            <h3>
              <span className="only-wide">In-App </span>Daily Snapshots
            </h3>
            <p className="meta only-wide">Automatic 7-day local recovery points</p>
            <ul>
              {snapshots.map(({ id }) => {
                const day = copyTitle(id)
                return (
                  <li key={id}>
                    <span className="row-text">
                      {day}
                      {id === today && ' · Today'}
                      {id.length > 10 && ' · Before restore'}
                    </span>
                    <button aria-label={`Restore ${day}`} onClick={() => restore(id, day)}>Restore</button>
                  </li>
                )
              })}
            </ul>
          </div>
          <div className="card list-card diagnostics">
            <div>
              <h3>Device Diagnostics</h3>
              <p className="meta">{storageLine(granted)}</p>
              {usage && (
                <>
                  <p>{usageLine(usage, GATE_GOAL)}</p>
                  <div className="usage-dots" aria-hidden="true">
                    {Array.from({ length: usage.window }, (_, i) => (
                      <span key={i} className="dot" data-used={i < usage.used} />
                    ))}
                  </div>
                </>
              )}
            </div>
            <ShieldArt />
          </div>
        </div>
      </div>
    </section>
  )
}
