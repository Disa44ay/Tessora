// Money spot illustration (mockup 04): an open ledger with a bookmark and a coin, in the same line style and tokens as HabitsArt. No currency sign on the coin (D13).
export function MoneyArt() {
  return (
    <svg className="money-art" viewBox="0 0 140 96" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g transform="rotate(-5 66 48)">
        <path d="M66 22 C52 12 30 12 16 18 V76 C30 70 52 70 66 80 C80 70 102 70 116 76 V18 C102 12 80 12 66 22 Z" fill="var(--card)" />
        <path d="M66 22 V80 M10 24 V82 C28 76 50 76 66 86 C82 76 104 76 122 82 V24" />
        <path d="M26 30 C36 27 46 28 56 32 M26 42 C36 39 46 40 56 44 M26 54 C36 51 46 52 56 56 M76 44 C86 40 96 39 106 42 M76 56 C86 52 96 51 106 54" />
        <path d="M88 14 V34 L94 29 L100 34 V14 Z" fill="var(--sapphire-fill)" stroke="var(--sapphire-fill)" />
      </g>
      <circle cx="112" cy="70" r="17" fill="var(--card)" stroke="var(--sapphire-fill)" />
      <circle cx="112" cy="70" r="10" stroke="var(--sapphire-fill)" />
    </svg>
  )
}
