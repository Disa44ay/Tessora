// Notes spot illustration (mockup 06): a notebook with a bookmark and a pen, in the same line style and tokens as MoneyArt.
export function NotesArt() {
  return (
    <svg className="notes-art" viewBox="0 0 140 96" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="94" cy="44" r="34" fill="var(--backing)" stroke="none" />
      <g transform="rotate(8 84 48)">
        <rect x="58" y="10" width="54" height="74" rx="6" fill="var(--card)" />
        <path d="M68 10 V84 M78 28 H102 M78 40 H102 M78 52 H92" />
        <path d="M94 84 V94 L99 90 L104 94 V84 Z" fill="var(--sapphire-fill)" stroke="var(--sapphire-fill)" />
      </g>
      <g transform="rotate(32 32 48)">
        <path d="M27 14 H37 V66 L32 80 L27 66 Z" fill="var(--card)" />
        <path d="M27 26 H37 M27 66 H37 M32 72 V80" />
      </g>
    </svg>
  )
}
