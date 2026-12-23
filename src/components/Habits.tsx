import { useState } from 'react'
import { Check, Plus } from 'lucide-react'
import { habitHue } from '../lib/build'
import { addDays, today, type Key } from '../lib/date'
import { play } from '../lib/extras'
import { useStore } from '../lib/store'
import { uid } from '../lib/tasks'

/** Tick a habit for the day. The bars are its last seven days. */
export function Habits({ date }: { date: Key }) {
  const { habits, toggleHabit, set, settings } = useStore()
  const [name, setName] = useState('')
  const now = today()
  const week = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6))
  return (
    <section className="card">
      <h2>Habits</h2>
      {habits.length === 0 && <p className="quiet">Small things you want to do most days.</p>}
      <ul className="habits">
        {habits.map((h, i) => {
          const on = h.days.includes(date)
          const n = week.filter((d) => h.days.includes(d)).length
          return (
            <li key={h.id} className={`c-${habitHue(h, i)}`}>
              <button role="checkbox" aria-checked={on} disabled={date > now} onClick={() => { if (!on && settings.sound) play('tick'); toggleHabit(h.id, date) }}>
                <span className="tick" data-on={on || undefined}>{on && <Check size={13} strokeWidth={3} aria-hidden />}</span>
                <span className="habit-name">{h.name}</span>
                <span className="bars" aria-hidden>{week.map((d) => <i key={d} data-on={h.days.includes(d) || undefined} />)}</span>
                <span className="sr">{n} of the last 7 days</span>
              </button>
            </li>
          )
        })}
      </ul>
      <form className="add-line" onSubmit={(e) => {
        e.preventDefault()
        if (!name.trim()) return
        set({ habits: [...habits, { id: uid(), name: name.trim(), days: [], hatch: habitHue({ id: '', name: '', days: [] }, habits.length) }] })
        setName('')
      }}>
        <Plus size={18} aria-hidden />
        <input value={name} placeholder="Add a habit" aria-label="Add a habit" enterKeyHint="done" onChange={(e) => setName(e.target.value)} />
      </form>
    </section>
  )
}
