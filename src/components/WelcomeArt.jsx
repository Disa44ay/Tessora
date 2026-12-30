// Welcome spot illustration (mockup 01): thin monoline art in the ink colour, mist-grey backing shapes, a few sapphire dots.
// Drawn for this app; colours come from the tokens so dark mode follows (D77).
export function WelcomeArt() {
  return (
    <svg className="welcome-art" viewBox="0 0 280 200" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="6" y="104" width="34" height="34" rx="6" fill="var(--backing)" stroke="none" />
      <rect x="228" y="84" width="34" height="34" rx="6" fill="var(--backing)" stroke="none" />
      <path d="M96 90 V60 M96 150 V170 M70 120 H40 M122 120 H152" stroke="var(--slot-border)" stroke-dasharray="3 5" />
      <rect x="28" y="24" width="82" height="76" rx="8" fill="var(--card)" />
      <path d="M28 44 H110 M50 18 V30 M88 18 V30" />
      <g fill="currentColor" stroke="none">
        <rect x="40" y="54" width="10" height="9" rx="2" /><rect x="58" y="54" width="10" height="9" rx="2" /><rect x="76" y="54" width="10" height="9" rx="2" />
        <rect x="40" y="70" width="10" height="9" rx="2" /><rect x="58" y="70" width="10" height="9" rx="2" />
      </g>
      <g fill="var(--sapphire-fill)" stroke="none"><rect x="94" y="54" width="10" height="9" rx="2" /><rect x="76" y="70" width="10" height="9" rx="2" /></g>
      <rect x="150" y="22" width="100" height="66" rx="8" fill="var(--card)" />
      <path d="M166 44 H232 M166 58 H210" />
      <rect x="198" y="68" width="34" height="8" rx="4" fill="var(--sapphire-fill)" stroke="none" />
      <circle cx="140" cy="116" r="26" fill="var(--card)" />
      <path d="M140 94 V100 M140 132 V138 M118 116 H124 M156 116 H162" />
      <path d="M152 104 L136 120 L142 126 Z" fill="var(--sapphire-fill)" stroke="var(--sapphire-fill)" />
      <rect x="40" y="132" width="86" height="60" rx="8" fill="var(--card)" />
      <circle cx="56" cy="148" r="5" fill="var(--sapphire-fill)" stroke="none" /><path d="M70 148 H112" />
      <circle cx="56" cy="164" r="5" /><path d="M70 164 H112" />
      <circle cx="56" cy="180" r="5" /><path d="M70 180 H96" />
      <rect x="158" y="106" width="76" height="86" rx="8" fill="var(--card)" />
      <path d="M170 124 H222 M170 138 H222 M170 152 H210 M170 166 H200" />
    </svg>
  )
}
