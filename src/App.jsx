import { useEffect, useState } from 'preact/hooks'
import { useRegisterSW } from 'virtual:pwa-register/preact'
import { HomeScreenHint } from './components/HomeScreenHint.jsx'
import { StorageWarning } from './components/StorageWarning.jsx'
import { UpdateNotice } from './components/UpdateNotice.jsx'
import { checkPersistence, markWarningShown } from './lib/persist.js'
import { shouldShowHomeScreenHint } from './lib/platform.js'
import { getMeta, setMeta } from './models/meta.js'

const store = { get: getMeta, set: setMeta }

export function App() {
  const [showStorageWarning, setShowStorageWarning] = useState(false)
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
      <p>Setup works.</p>
    </main>
  )
}
