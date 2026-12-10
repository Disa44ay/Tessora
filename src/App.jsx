import { useEffect, useState } from 'preact/hooks'
import { useRegisterSW } from 'virtual:pwa-register/preact'
import { exportBackup } from './controllers/actions.js'
import { startAutoBackup, syncFolder } from './controllers/folder.js'
import { snapshotOnOpen } from './controllers/snapshot.js'
import { BackupBanner } from './components/BackupBanner.jsx'
import { HomeScreenHint } from './components/HomeScreenHint.jsx'
import { MessageArea } from './components/MessageArea.jsx'
import { ReconnectButton } from './components/ReconnectButton.jsx'
import { StorageWarning } from './components/StorageWarning.jsx'
import { UpdateNotice } from './components/UpdateNotice.jsx'
import { backupReminder, lastExportedLine } from './lib/backup-reminder.js'
import { checkPersistence, markWarningShown } from './lib/persist.js'
import { shouldShowHomeScreenHint } from './lib/platform.js'
import { getMeta, setMeta } from './models/meta.js'
import { BackupPage } from './pages/BackupPage.jsx'
import { FirstRunPage } from './pages/FirstRunPage.jsx'

const store = { get: getMeta, set: setMeta }

export function App() {
  const [showStorageWarning, setShowStorageWarning] = useState(false)
  const [firstRunDone, setFirstRunDone] = useState(null) // null while the device setting is being read
  const [page, setPage] = useState('home')
  const [message, setMessage] = useState('')
  const [lastExportAt, setLastExportAt] = useState(null)
  const [needsReconnect, setNeedsReconnect] = useState(false)
  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  useEffect(() => {
    checkPersistence(navigator, store)
      .then(async ({ showWarning }) => {
        if (!showWarning) return
        setShowStorageWarning(true)
        await markWarningShown(store)
      })
      .catch(() => setShowStorageWarning(true)) // the on-device database is blocked: still show the page, with the warning
  }, [])

  const readLastExport = () => getMeta('last_export_at').then((v) => setLastExportAt(v ?? null))

  useEffect(() => {
    getMeta('first_run_done').then((v) => setFirstRunDone(v === true))
    readLastExport()
  }, [])

  // Daily snapshot, then read and write the backup folder, then keep writing after changes (D46, D50).
  useEffect(() => {
    snapshotOnOpen()
      .then(() => syncFolder())
      .then(onFolderResult)
      .catch(() => {}) // a blocked database is already explained by the storage warning
    return startAutoBackup({ onResult: onFolderResult })
  }, [])

  // Every result of a folder action: remember whether permission is still missing, and show the message.
  const onFolderResult = (r) => {
    setNeedsReconnect(r.status === 'needs_permission')
    if (r.message) setMessage(r.message)
  }

  const finishFirstRun = () => setMeta('first_run_done', true).then(() => setFirstRunDone(true))

  const showHint = shouldShowHomeScreenHint({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: navigator.standalone === true,
    displayStandalone: window.matchMedia('(display-mode: standalone)').matches,
  })

  return (
    <main>
      {showStorageWarning && <StorageWarning />}
      {showHint && <HomeScreenHint />}
      {needRefresh && <UpdateNotice onUpdate={() => updateServiceWorker(true)} />}
      <h1>{__APP_NAME__}</h1>
      <MessageArea message={message} />
      {firstRunDone === false && <FirstRunPage onDone={finishFirstRun} show={setMessage} />}
      {firstRunDone && (
        <>
          {backupReminder(lastExportAt) && (
            <BackupBanner
              text={backupReminder(lastExportAt)}
              onExport={async () => {
                setMessage((await exportBackup()).message)
                readLastExport()
              }}
            />
          )}
          <p>{lastExportedLine(lastExportAt)}</p>
          {needsReconnect && page === 'home' && <ReconnectButton onResult={onFolderResult} />}
          {page === 'home' && (
            <>
              <p>Setup works.</p>
              <button onClick={() => setPage('backup')}>Backup</button>
            </>
          )}
          {page === 'backup' && (
            <BackupPage needsReconnect={needsReconnect} onReconnect={onFolderResult} onExported={readLastExport} onBack={() => setPage('home')} show={setMessage} />
          )}
        </>
      )}
    </main>
  )
}
