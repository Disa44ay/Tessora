import { startFromFile, startFromFolder } from '../controllers/actions.js'

// D36: two buttons. Where the browser can pick a folder, "Existing user" reads it; otherwise it asks for a backup file.
export function FirstRunPage({ onDone, show }) {
  const canPickFolder = Boolean(globalThis.showDirectoryPicker)

  async function fromFolder() {
    const result = await startFromFolder()
    show(result.message)
    if (['saved', 'nothing'].includes(result.status)) onDone()
  }

  async function fromFile(event) {
    const file = event.target.files[0]
    if (!file) return
    const result = await startFromFile(await file.text())
    show(result.message)
    if (result.status === 'imported') onDone()
  }

  return (
    <section>
      <h2>Welcome</h2>
      <button onClick={onDone}>New user</button>
      {canPickFolder ? (
        <button onClick={fromFolder}>Existing user</button>
      ) : (
        <label>
          Existing user: choose your backup file <input type="file" accept=".json,application/json" onChange={fromFile} />
        </label>
      )}
    </section>
  )
}
