// Habits spot illustration (mockup 03): a calendar, a notepad and a compass, in the same line style and tokens as WelcomeArt.
export function HabitsArt() {
  return (
    <svg className="habits-art" viewBox="0 0 180 130" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <g transform="rotate(8 126 50)">
        <rect x="94" y="14" width="62" height="78" rx="6" fill="var(--card)" />
        <path d="M104 8 V20 M116 8 V20 M128 8 V20 M140 8 V20 M106 36 H144 M106 48 H144 M106 60 H132" />
      </g>
      <g transform="rotate(-6 62 66)">
        <rect x="20" y="28" width="84" height="76" rx="8" fill="var(--card)" />
        <path d="M20 48 H104 M42 22 V34 M82 22 V34" />
        <g fill="currentColor" stroke="none">
          <rect x="32" y="58" width="10" height="9" rx="2" /><rect x="50" y="58" width="10" height="9" rx="2" /><rect x="68" y="58" width="10" height="9" rx="2" />
          <rect x="32" y="74" width="10" height="9" rx="2" /><rect x="50" y="74" width="10" height="9" rx="2" />
        </g>
        <g fill="var(--sapphire-fill)" stroke="none"><rect x="86" y="58" width="10" height="9" rx="2" /><rect x="68" y="74" width="10" height="9" rx="2" /></g>
      </g>
      <circle cx="126" cy="96" r="26" fill="var(--card)" stroke="var(--sapphire-fill)" stroke-width="5" />
      <path d="M126 78 V83 M126 109 V114 M108 96 H113 M139 96 H144" />
      <path d="M138 84 L122 100 L128 106 Z" fill="var(--sapphire-fill)" stroke="var(--sapphire-fill)" />
    </svg>
  )
}
