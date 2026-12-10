export function BackupBanner({ text, onExport }) {
  return (
    <p role="alert">
      {text} <button onClick={onExport}>Export</button>
    </p>
  )
}
