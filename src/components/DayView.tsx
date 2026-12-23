import { Check, Share } from 'lucide-react'
import { fmt, fmtRelative, today } from '../lib/date'
import { shareDay, useAccount } from '../lib/account'
import { sharedToken, useStore, useUI } from '../lib/store'
import { occOn, streak } from '../lib/tasks'
import { AddLine } from './bits'
import { Period } from './CalHeader'
import { Late } from './DayCard'
import { Row } from './Row'
import { TimeGrid } from './TimeGrid'

export function DayView() {
  const date = useUI((s) => s.date)
  const { tasks, habits, notes, toggleHabit, set } = useStore()
  const online = useAccount((s) => s.state === 'in')
  const loose = occOn(tasks, date).filter((o) => o.task.time === null)
  const now = today()
  const near = fmtRelative(date)
  const named = ['Today', 'Tomorrow', 'Yesterday'].includes(near)

  return (
    <div className="page">
      <header className="page-head">
        <h1>{named ? near : fmt(date, { weekday: 'long' })} <span>{fmt(date, { ...(named && { weekday: 'long' }), day: 'numeric', month: 'long' })}</span></h1>
        {!sharedToken && online && <button className="round" aria-label="Share this day" title="Share this day" onClick={() => shareDay(date)}><Share size={18} /></button>}
        <Period />
      </header>
      {date === now && <Late />}
      <div className="day">
        <section className="card"><TimeGrid dates={[date]} hour={64} key={date} /></section>
        <aside>
          <section className="card">
            <h2>Any time</h2>
            {loose.length > 0 && <ul>{loose.map((o) => <Row key={o.task.id} occ={o} />)}</ul>}
            {loose.length === 0 && sharedToken && <p className="quiet">Nothing here.</p>}
            <AddLine day={date} />
          </section>
          {!sharedToken && habits.length > 0 && (
            <section className="card">
              <h2>Habits</h2>
              <div className="habits">
                {habits.map((h) => {
                  const run = streak(h.days, now)
                  return (
                    <button key={h.id} role="checkbox" aria-checked={h.days.includes(date)} disabled={date > now} onClick={() => toggleHabit(h.id, date)}>
                      {h.days.includes(date) && <Check size={15} strokeWidth={2.6} aria-hidden />}{h.name}{run > 1 && <small>{run} days</small>}
                    </button>
                  )
                })}
              </div>
            </section>
          )}
          {!sharedToken && (
            <section className="card">
              <h2><label htmlFor="note">Notes</label></h2>
              <textarea id="note" key={date} rows={3} placeholder="Write something" value={notes[date] ?? ''} onChange={(e) => {
                const { [date]: _, ...others } = notes
                set({ notes: e.target.value ? { ...others, [date]: e.target.value } : others })
              }} />
            </section>
          )}
        </aside>
      </div>
    </div>
  )
}
