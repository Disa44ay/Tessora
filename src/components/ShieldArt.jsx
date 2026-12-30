// Settings spot illustration (mockup 07): a shield with a sapphire centre, in the same line style and tokens as MoneyArt.
export function ShieldArt() {
  return (
    <svg className="shield-art" viewBox="0 0 120 120" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="60" cy="60" r="44" fill="var(--backing)" stroke="none" />
      <path d="M60 22 C70 30 80 33 90 34 V58 C90 78 78 91 60 99 C42 91 30 78 30 58 V34 C40 33 50 30 60 22 Z" fill="var(--card)" />
      <path d="M60 34 V48 M60 70 V86" />
      <circle cx="60" cy="59" r="7" fill="var(--sapphire-fill)" stroke="none" />
      <path d="M60 6 V12 M10 60 H16 M104 60 H110 M24 24 L28 28 M96 24 L92 28" />
    </svg>
  )
}
