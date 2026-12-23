import { useMemo } from 'react'
import { floorId, nextUp } from '../lib/build'
import { fmtDur, nowMinutes, today, type Key } from '../lib/date'
import { applyBlueprint } from '../lib/quick'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'
import { AddLine, Seg } from './bits'
import { Late } from './DayCard'
import { Habits } from './Habits'
import { Hero } from './Hero'
import { Row } from './Row'
import { TimeGrid } from './TimeGrid'

export function DayView() {
  const date = useUI((s) => s.date)
  const hours = useUI((s) => s.hours)
  const tasks = useStore((s) => s.tasks)
  const blueprints = useStore((s) => s.blueprints)
  const occ = useMemo(() => occOn(tasks, date), [tasks, date])
  const loose = occ.filter((o) => o.task.time === null)
  const next = date === today() ? nextUp(tasks, date, nowMinutes()) : null
  const row = (o: (typeof occ)[number]) => <Row key={o.task.id} occ={o} next={!!next && floorId(next) === floorId(o)} />

  return (
    <div className="page">
      <Hero key={date} date={date} occ={occ} />
      <div className="day">
        <section className="card plan">
          <header className="card-head">
            <h2>Plan</h2>
            {occ.length > 0 && <span className="quiet">{fmtDur(load(occ))}</span>}
            <Seg label="Show as" value={hours} options={[[false, 'List'], [true, 'Hours']]} onChange={(v) => useUI.setState({ hours: v })} />
          </header>
          {date === today() && <Late />}
          {hours ? (
            <>
              {loose.length > 0 && <ul>{loose.map(row)}</ul>}
              <TimeGrid dates={[date]} hour={60} key={date} />
            </>
          ) : occ.length > 0 && <ul>{occ.map(row)}</ul>}
          {!occ.length && (sharedToken
            ? <p className="quiet">Nothing here.</p>
            : !hours && blueprints.length > 0 && (
              <div className="start-with"><p className="quiet">Start with a template, or type your first task below.</p>
                <div className="chips-row">{blueprints.slice(0, 4).map((b) => <button key={b.id} className={`tint c-${b.hatch}`} onClick={() => applyBlueprint(b, date)}>{b.name}</button>)}</div></div>
            ))}
          <AddLine day={date} label={occ.length ? 'Add a task' : 'Add a task, like “Call Sam 3pm 15m”'} />
          {!sharedToken && occ.length > 0 && <button className="link" onClick={() => useUI.setState({ templatesOpen: true })}>Templates</button>}
        </section>
        {!sharedToken && <aside><Habits date={date} /><Notes date={date} /></aside>}
      </div>
    </div>
  )
}

function Notes({ date }: { date: Key }) {
  const { notes, set } = useStore()
  return (
    <section className="card">
      <h2><label htmlFor="note">Notes</label></h2>
      <textarea id="note" key={date} rows={3} placeholder="Write something" value={notes[date] ?? ''} onChange={(e) => {
        const { [date]: _, ...others } = notes
        set({ notes: e.target.value ? { ...others, [date]: e.target.value } : others })
      }} />
    </section>
  )
}
