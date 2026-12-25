import { recoverFromFile, recoverFromFolder, startFromFile, startFromFolder } from '../controllers/actions.js'
import { FolderPromptHint } from '../components/FolderPromptHint.jsx'
import { RECOVER_CONFIRM } from '../lib/messages.js'

// D36: two buttons. Where the browser can pick a folder, "Existing User" reads it; otherwise it asks for a backup file.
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
      <div className="actions">
        <button onClick={onDone}>New User</button>
        {canPickFolder && <button onClick={fromFolder}>Existing User</button>}
      </div>
      {canPickFolder ? (
        <FolderPromptHint />
      ) : (
        <label>
          Existing User: Choose Your Backup File <input type="file" accept=".json,application/json" onChange={fromFile} />
        </label>
      )}
    </section>
  )
}
