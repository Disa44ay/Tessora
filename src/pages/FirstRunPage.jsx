import { recoverFromFile, recoverFromFolder, startFromFile, startFromFolder } from '../controllers/actions.js'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { RECOVER_CONFIRM } from '../lib/messages.js'

// D36: New User, or restore data. Restore Data takes a backup file, and a folder where the browser can pick one (labels from the design reference, user 2026-12-26).
export function FirstRunPage({ onDone, show }) {
  const canPickFolder = Boolean(globalThis.showDirectoryPicker)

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
      <h2>Welcome</h2>
      <button className="prominent" onClick={onDone}>New User</button>
      <div className="card">
        <h3>Restore Data</h3>
        <label>
          Choose Backup File <input type="file" accept=".json,application/json" onChange={fromFile} />
        </label>
        {canPickFolder && (
          <div className="actions">
            <button onClick={fromFolder}>Choose Folder</button>
          </div>
        )}
        {canPickFolder && <FolderPromptHint />}
      </div>
    </section>
  )
}
