// Asks the browser to keep this app's data. Runs on every launch (ROADMAP Task 1).
// `nav` is the browser's navigator (or a stand-in in tests); `store` has get(key) and set(key, value).
export async function checkPersistence(nav, store) {
  let granted = false
  try {
    granted = (await nav?.storage?.persist?.()) === true
  } catch {
    granted = false
  }
  await store.set('persist_granted', granted)
  const alreadyWarned = (await store.get('persist_warning_shown')) === true
  return { granted, showWarning: !granted && !alreadyWarned }
}

export function markWarningShown(store) {
  return store.set('persist_warning_shown', true)
}
