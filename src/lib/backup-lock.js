// One tab at a time may read or write the backup folder or replace the data. Without browser locks the action just runs.
// A lock cannot be taken again inside itself: code that runs under it calls the unlocked function, never this one.
export const underBackupLock = (action) => {
  const locks = globalThis.navigator?.locks
  return locks ? locks.request('tessora-backup', action) : action()
}
