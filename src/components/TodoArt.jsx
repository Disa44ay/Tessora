// To-dos spot illustration (mockup 05): a checklist with a clock, in the same line style and tokens as MoneyArt.
export function TodoArt() {
  return (
    <svg className="todo-art" viewBox="0 0 140 96" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <circle cx="52" cy="54" r="34" fill="var(--backing)" stroke="none" />
      <path d="M40 10 H82 L98 26 V86 H40 Z" fill="var(--card)" />
      <path d="M82 10 V26 H98 M64 34 H86 M64 50 H86 M64 66 H76" />
      <path d="M48 46 H56 V54 H48 Z M48 62 H56 V70 H48 Z" />
      <path d="M48 34 L51 38 L57 30" stroke="var(--sapphire-fill)" stroke-width="3" />
      <circle cx="98" cy="72" r="16" fill="var(--card)" stroke="var(--sapphire-fill)" />
      <path d="M98 62 V72 L105 76" />
    </svg>
  )
}
