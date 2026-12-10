import { reconnect } from '../controllers/actions.js'

// Shown whenever the browser has taken back permission to write to the backup folder.
export function ReconnectButton({ onResult }) {
  return <button onClick={async () => onResult(await reconnect())}>Reconnect folder</button>
}
