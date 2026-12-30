import { useState } from 'preact/hooks'
import { EditDialog } from './EditDialog.jsx'

// D79: each choice opens the screen that holds its form. Money saves on its own Income or Expense tap, so both open Money.
const CHOICES = [
  ['Habit', 'habits'],
  ['Expense', 'money'],
  ['Income', 'money'],
  ['To-do', 'tasks'],
  ['Note', 'notes'],
]

// Picking, Cancel and Escape show no message on purpose: the screen change is the result (D82, D84).
export function QuickAdd({ show, onPage }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className="prominent" onClick={() => setOpen(true)}>
        Quick Add
      </button>
      {open && (
        <EditDialog title="Quick Add" show={show} onClose={() => setOpen(false)}>
          {(close) => (
            <div className="quick-add">
              {CHOICES.map(([label, page]) => (
                <button key={label} type="button" onClick={() => onPage(page)}>
                  {label}
                </button>
              ))}
              <button type="button" onClick={close}>
                Cancel
              </button>
            </div>
          )}
        </EditDialog>
      )}
    </>
  )
}
