// Plain buttons for now; the bottom-bar design comes in Task 10. A screen is added here when its task is built.
const PAGES = [
  ['habits', 'Habits'],
  ['tasks', 'To-dos'],
  ['money', 'Money'],
  ['dashboard', 'Dashboard'],
  ['notes', 'Notes'],
  ['backup', 'Backup'],
  ['settings', 'Settings'],
]

export function NavBar({ page, onPage }) {
  return (
    <nav>
      {PAGES.map(([id, label]) => (
        <button key={id} onClick={() => onPage(id)} aria-current={page === id ? 'page' : undefined}>
          {label}
        </button>
      ))}
    </nav>
  )
}
