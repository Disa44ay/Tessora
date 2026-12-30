import { addHabit } from '../controllers/habits.js'
import { localDate } from '../lib/date.js'
import { STARTER_HABITS } from '../lib/habits.js'
import { habitMessage } from '../lib/messages.js'
import { nameKey } from '../lib/names.js'
import { useOneAtATime } from './useOneAtATime.js'

// D78: one tap adds the habit starting today; a chip hides once its habit exists. names is every live habit's name.
export function StarterChips({ names, show, onChanged }) {
  const once = useOneAtATime()
  const taken = new Set(names.map(nameKey))
  const chips = STARTER_HABITS.filter((name) => !taken.has(nameKey(name)))

  async function addStarter(name) {
    const result = await addHabit({ name, start_date: localDate(new Date()) })
    show(habitMessage(result, 'add'))
    if (result.status === 'saved') onChanged()
  }

  if (chips.length === 0) return null
  return (
    <div className="chips">
      {chips.map((name) => (
        <button key={name} type="button" className="chip" onClick={() => once(addStarter)(name)}>
          + {name}
        </button>
      ))}
    </div>
  )
}
