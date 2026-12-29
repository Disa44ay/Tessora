// True when the "Add to Home Screen" hint should show: iPhone or iPad Safari, outside the installed app.
// An iPad in desktop mode reports itself as a Mac, so a Mac with touch points counts as an iPad.
export function shouldShowHomeScreenHint(env) {
  if (!env) return false
  const { userAgent = '', maxTouchPoints = 0, standalone = false, displayStandalone = false } = env
  if (standalone || displayStandalone) return false
  const isIosDevice = /iPhone|iPad|iPod/.test(userAgent)
  const isIpadAsMac = /Macintosh/.test(userAgent) && maxTouchPoints > 1
  if (!isIosDevice && !isIpadAsMac) return false
  return !/CriOS|FxiOS|EdgiOS|OPiOS/.test(userAgent)
}

// D67: Android shows two permission questions after a folder is picked, so a line says to tap Allow both times.
export function shouldShowFolderPromptHint(env) {
  return Boolean(env?.hasDirectoryPicker) && /Android/.test(env.userAgent ?? '')
}
