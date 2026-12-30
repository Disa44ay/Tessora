import { useEffect, useState } from 'preact/hooks'
import { useRegisterSW } from 'virtual:pwa-register/preact'
import { exportBackup } from './controllers/actions.js'
import { startAutoBackup, syncFolderOrFailed } from './controllers/folder.js'
import { joinExisting } from './controllers/import.js'
import { snapshotOnOpen } from './controllers/snapshot.js'
import { BackupBanner } from './components/BackupBanner.jsx'
import { CountryPicker } from './components/CountryPicker.jsx'
import { MessageContext } from './components/EditDialog.jsx'
import { HomeScreenHint } from './components/HomeScreenHint.jsx'
import { MessageArea } from './components/MessageArea.jsx'
import { NavBar, SettingsButton } from './components/NavBar.jsx'
import { ReconnectButton } from './components/ReconnectButton.jsx'
import { StorageWarning } from './components/StorageWarning.jsx'
import { UpdateNotice } from './components/UpdateNotice.jsx'
import { backupReminder, exportedPill } from './lib/backup-reminder.js'
import { currencyFor } from './lib/currencies.js'
import { checkPersistence, markWarningShown } from './lib/persist.js'
import { shouldShowHomeScreenHint } from './lib/platform.js'
import { getMeta, setMeta } from './models/meta.js'
import { FirstRunPage } from './pages/FirstRunPage.jsx'
import { NotesPage } from './pages/NotesPage.jsx'
import { TasksPage } from './pages/TasksPage.jsx'
import { DashboardPage } from './pages/DashboardPage.jsx'
import { MoneyPage } from './pages/MoneyPage.jsx'
import { HabitsPage } from './pages/HabitsPage.jsx'
import { SettingsPage } from './pages/SettingsPage.jsx'
import { loadSettings } from './controllers/settings.js'
import { loadTasks } from './controllers/tasks.js'
import { datesText, joinedText, reminderMessage } from './lib/messages.js'
import { unsaved } from './lib/unsaved.js'

const store = { get: getMeta, set: setMeta }

export function App() {
  const [showStorageWarning, setShowStorageWarning] = useState(false)
  const [firstRunDone, setFirstRunDone] = useState(null) // null while the device setting is being read
  const [page, setPage] = useState('habits')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState('') // the page's quiet status line (D78); a message takes its place
  const [country, setCountry] = useState(undefined) // undefined while read; null when never chosen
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
    loadSettings().then((s) => setCountry(s.country))
  }, [])

  // Daily snapshot, then read and write the backup folder, then keep writing after changes (D46, D50).
  useEffect(() => {
    snapshotOnOpen()
      .then(joinExisting) // D67: duplicates already on the device, after today's copy is taken
      .then(({ joined, datesChanged }) => {
        const text = [joinedText(joined), datesText(datesChanged)].filter(Boolean).join(' ')
        if (text) setMessage(text)
      })
      .then(() => syncFolderOrFailed())
      .then(onFolderResult)
      .catch(() => {}) // a blocked database is already explained by the storage warning
    return startAutoBackup({ onResult: onFolderResult })
  }, [])

  // The app can stay open for days, so a new day's copy is also taken when the user comes back to it (D46).
  useEffect(() => {
    const onReturn = () => !document.hidden && snapshotOnOpen().catch(() => {}) // a failed copy is tried again at the next return
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('focus', onReturn)
    return () => {
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('focus', onReturn)
    }
  }, [])

  // The browser's own question before a reload or a closed tab loses typed text.
  useEffect(() => {
    const ask = (e) => !unsaved.canReload() && e.preventDefault()
    window.addEventListener('beforeunload', ask)
    return () => window.removeEventListener('beforeunload', ask)
  }, [])

  // Every result of a folder action: remember whether permission is still missing, and show the message.
  const onFolderResult = (r) => {
    if (r.status !== 'busy') setNeedsReconnect(r.status === 'needs_permission') // a busy answer says nothing about the permission (D57)
    if (r.message) setMessage(r.message)
  }

  // Importing a backup can bring the country with it, so read it again after first run.
  // Reminder on open: pending to-dos that are due now or earlier (D22).
  const ready = firstRunDone === true && typeof country === 'string'
  useEffect(() => {
    if (!ready) return
    loadTasks(new Date()).then((r) => {
      const text = reminderMessage(r.reminder)
      if (text) setMessage(text)
    })
  }, [ready])

  const finishFirstRun = () =>
    setMeta('first_run_done', true)
      .then(loadSettings)
      .then((s) => {
        setCountry(s.country)
        setFirstRunDone(true)
      })

  // D77: a message clears only when the user taps a tab or the gear.
  // D98: an add form with typed text asks first. Today's drafts are dropped without asking (D80).
  const goTo = (next) => {
    if (next !== page && page !== 'dashboard' && !unsaved.canReload() && !confirm('Discard changes?')) return
    setMessage('')
    setPage(next)
  }

  const showHint = shouldShowHomeScreenHint({
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints,
    standalone: navigator.standalone === true,
    displayStandalone: window.matchMedia('(display-mode: standalone)').matches,
  })

  return (
    <MessageContext.Provider value={message}>
      <div className="top-bar">
        <header className="top">
          <h1 className="wordmark">{__APP_NAME__}</h1>
          {ready && <NavBar page={page} onPage={goTo} />}
          <div className="top-right">
            {ready && <span className="status-pill">{exportedPill(lastExportAt)}</span>}
            {firstRunDone === false && (
              <span className="status-pill">
                <span className="pill-long">100% Offline · Private by Design</span>
                <span className="pill-short">Offline</span>
              </span>
            )}
            {ready && <SettingsButton page={page} onPage={goTo} />}
          </div>
        </header>
        <MessageArea message={message} />
      </div>
      {status && !message && (
        <p className="status-line">
          <strong>Status:</strong> {status}
        </p>
      )}
      <main>
        {showStorageWarning && <StorageWarning />}
        {showHint && <HomeScreenHint />}
        {needRefresh && <UpdateNotice onUpdate={() => updateServiceWorker(true)} />}
        {firstRunDone === false && <FirstRunPage onDone={finishFirstRun} show={setMessage} />}
        {firstRunDone && country === null && <CountryPicker current={null} onSaved={(r) => setCountry(r.country)} show={setMessage} />}
        {firstRunDone && country !== undefined && country !== null && (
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
            {needsReconnect && page === 'habits' && <ReconnectButton onResult={onFolderResult} />}
            {page === 'habits' && <HabitsPage show={setMessage} onStatus={setStatus} />}
            {page === 'notes' && <NotesPage show={setMessage} onStatus={setStatus} />}
            {page === 'tasks' && <TasksPage show={setMessage} onStatus={setStatus} />}
            {page === 'dashboard' && <DashboardPage currency={currencyFor(country)} show={setMessage} onPage={goTo} />}
            {page === 'money' && <MoneyPage currency={currencyFor(country)} show={setMessage} onStatus={setStatus} />}
            {page === 'settings' && (
              <SettingsPage country={country} onSaved={(r) => setCountry(r.country)} needsReconnect={needsReconnect} onReconnect={onFolderResult} lastExportAt={lastExportAt} onExported={readLastExport} show={setMessage} onStatus={setStatus} />
            )}
          </>
        )}
      </main>
      <footer className="site-footer">MIT Licensed · github.com/Disa44ay/Tessora</footer>
    </MessageContext.Provider>
  )
}
