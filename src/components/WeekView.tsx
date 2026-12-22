import { Plus } from 'lucide-react'
import { fmt, fmtDur, sameMonth, today, weekKeys } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'
import { Period } from './Period'
import { Row } from './Row'
import { TimeGrid } from './TimeGrid'
import { useWide } from './useWide'

export function WeekView() {
  const { date, go, create } = useUI()
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.settings.weekStart)
  const wide = useWide(860)
  const keys = weekKeys(date, weekStart)
  const days = keys.map((k) => ({ key: k, occ: occOn(tasks, k) }))
  const all = days.flatMap((d) => d.occ)
  const most = Math.max(480, ...days.map((d) => load(d.occ)))
  const one = sameMonth(keys[0], keys[6])

  return (
    <div className="week">
      <header className="bar">
        <div className="title-cell">
          <h1 className="display">{fmt(keys[0], one ? { day: 'numeric' } : { day: 'numeric', month: 'short' })}–{fmt(keys[6], { day: 'numeric', month: 'short' })}</h1>
          <Period />
        </div>
        <dl className="facts">
          <div><dt>Planned</dt><dd>{fmtDur(load(all))}</dd></div>
          <div><dt>Done</dt><dd>{all.filter((o) => o.done).length}/{all.length}</dd></div>
        </dl>
      </header>
      {wide ? (
        <>
          <div className="week-head">
            <span />
            {days.map(({ key, occ }) => {
              const loose = occ.filter((o) => o.task.time === null)
              const mins = load(occ)
              return (
                <div key={key} data-today={key === today() || undefined}>
                  <button className="week-day" onClick={() => go('day', key)}>
                    <span className="mono">{fmt(key, { weekday: 'short' })}</span>
                    <b>{+key.slice(8)}</b>
                    <span className="mono mins">{mins ? fmtDur(mins) : 'Free'}</span>
                  </button>
                  <i className="gauge" style={{ '--f': mins / most, '--d': load(occ.filter((o) => o.done)) / most } as React.CSSProperties} />
                  {loose.length > 0 && <ul className="rows">{loose.map((o) => <Row key={o.task.id} occ={o} />)}</ul>}
                </div>
              )
            })}
          </div>
          <TimeGrid dates={keys} hour={52} key={keys[0]} />
        </>
      ) : (
        <div className="agenda">
          {days.map(({ key, occ }) => (
            <section key={key} data-today={key === today() || undefined}>
              <header>
                <button onClick={() => go('day', key)}><b>{+key.slice(8)}</b> <span>{fmt(key, { weekday: 'long' })}</span></button>
                <button className="icon" aria-label={`Add a task on ${fmt(key, { weekday: 'long' })}`} onClick={() => create({ date: key })}><Plus size={18} /></button>
              </header>
              {occ.length ? <ul className="rows">{occ.map((o) => <Row key={o.task.id} occ={o} />)}</ul> : <p className="quiet">Free</p>}
            </section>
          ))}
        </div>
      )}
    </div>
  )
}
