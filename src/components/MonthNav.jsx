const Chevron = ({ d }) => (
  <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path d={d} />
  </svg>
)

// The month between two arrow buttons in a page's title row (mockups 03 and 04). onMove gets -1 or 1.
export const MonthNav = ({ title, onMove }) => (
  <div className="month-nav">
    <button type="button" aria-label="Previous Month" onClick={() => onMove(-1)}>
      <Chevron d="M15 5 L8 12 L15 19" />
    </button>
    <span className="month-title">{title}</span>
    <button type="button" aria-label="Next Month" onClick={() => onMove(1)}>
      <Chevron d="M9 5 L16 12 L9 19" />
    </button>
  </div>
)
