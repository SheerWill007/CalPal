import { useState } from 'react'
import { addDays, diffDays, fmt, fmtDur, fmtRelative, today, toKey } from '../lib/date'
import { shareDay, useAccount } from '../lib/account'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, occOn, overdue, streak } from '../lib/tasks'
import { Period } from './Period'
import { Row } from './Row'
import { TimeGrid } from './TimeGrid'

export function DayView() {
  const { date, create } = useUI()
  const { tasks, habits, notes, sessions, toggleHabit, carry, set } = useStore()
  const occ = occOn(tasks, date)
  const loose = occ.filter((o) => o.task.time === null)
  const now = today()
  const late = date === now ? overdue(tasks, now) : []
  const focused = sessions.filter((s) => toKey(new Date(s.at)) === date).reduce((n, s) => n + s.min, 0)
  const online = useAccount((s) => s.state === 'in')
  const [choosing, setChoosing] = useState(false)
  const open = occ.filter((o) => !o.done && o.task.repeat === 'none')

  return (
    <div className="day">
      <aside className="day-info">
        <header className="title-cell">
          <p className="mono">{Math.abs(diffDays(now, date)) < 2 ? fmtRelative(date) : date.slice(0, 4)}</p>
          <h1 className="display">{fmt(date, { weekday: 'long' })}</h1>
          <p className="day-date">{fmt(date, { day: 'numeric', month: 'long' })}</p>
          <div className="tools">
            <Period />
            {!sharedToken && online && <button className="btn" onClick={() => shareDay(date)}>Share day</button>}
          </div>
        </header>
        <dl className="facts">
          <div><dt>Planned</dt><dd>{occ.length ? fmtDur(load(occ)) : '0h'}</dd></div>
          <div><dt>Done</dt><dd>{occ.filter((o) => o.done).length}/{occ.length}</dd></div>
          {!sharedToken && <div><dt>Focused</dt><dd>{fmtDur(focused)}</dd></div>}
        </dl>
        {late.length > 0 && !sharedToken && (
          <section className="panel late">
            <h2>{late.length} unfinished from earlier</h2>
            {choosing
              ? <ul className="rows">{late.map((t) => <Row key={t.id} occ={{ task: t, date: t.date!, done: false }} />)}</ul>
              : <p>{late.slice(0, 2).map((t) => t.title).join(', ')}{late.length > 2 && ` and ${late.length - 2} more`}</p>}
            <div className="actions">
              <button className="btn solid" onClick={() => carry(late.map((t) => t.id), now)}>Move to today</button>
              <button className="btn" onClick={() => setChoosing(!choosing)}>{choosing ? 'Hide list' : 'Show list'}</button>
            </div>
          </section>
        )}
        {open.length > 0 && date <= now && !sharedToken && (
          <section className="panel">
            <button className="btn" onClick={() => carry(open.map((o) => o.task.id), addDays(now, 1))}>Move {open.length} unfinished to tomorrow</button>
          </section>
        )}
      </aside>

      <TimeGrid dates={[date]} hour={68} key={date} />

      <aside className="day-side">
        <section className="panel">
          <h2>Any time</h2>
          {loose.length > 0 && <ul className="rows">{loose.map((o) => <Row key={o.task.id} occ={o} />)}</ul>}
          {loose.length === 0 && <p className="quiet">{sharedToken ? 'Nothing without a time.' : 'Tasks without a time wait here. Drag one onto the timeline to place it.'}</p>}
          {!sharedToken && <button className="btn" onClick={() => create({ date, dur: 30 })}>Add a task</button>}
        </section>
        {!sharedToken && <><section className="panel">
          <h2>Habits</h2>
          {habits.length === 0 && <p className="quiet">Add habits in settings to track them here.</p>}
          <ul className="habits">
            {habits.map((h) => {
              const run = streak(h.days, now)
              return (
                <li key={h.id}>
                  <button role="checkbox" aria-checked={h.days.includes(date)} onClick={() => toggleHabit(h.id, date)} disabled={date > now}>
                    <span>{h.name}</span>
                    <span className="mono">{run > 1 ? `${run} days` : ''}</span>
                    <span className="run" aria-hidden>
                      {Array.from({ length: 14 }, (_, i) => addDays(date, i - 13)).map((d) => <i key={d} data-on={h.days.includes(d) || undefined} data-day-now={d === date || undefined} />)}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
        <section className="panel grow">
          <label htmlFor="note"><h2>Notes</h2></label>
          <textarea id="note" key={date} placeholder="Anything worth keeping from the day" value={notes[date] ?? ''} onChange={(e) => {
            const { [date]: _, ...others } = notes
            set({ notes: e.target.value ? { ...others, [date]: e.target.value } : others })
          }} />
        </section></>}
      </aside>
    </div>
  )
}
