import { FOLDER_PROMPT_HINT } from '../lib/messages.js'
import { shouldShowFolderPromptHint } from '../lib/platform.js'

// D67: a line near Choose Folder on Android only.
export function FolderPromptHint() {
  const show = shouldShowFolderPromptHint({ userAgent: navigator.userAgent, hasDirectoryPicker: Boolean(globalThis.showDirectoryPicker) })
  return show ? <p>{FOLDER_PROMPT_HINT}</p> : null
}
