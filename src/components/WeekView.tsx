import { fmt, today, weekKeys } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { occOn } from '../lib/tasks'
import { AddLine } from './bits'
import { CalHeader } from './CalHeader'
import { Row } from './Row'
import { TimeGrid } from './TimeGrid'
import { useWide } from './useWide'

export function WeekView() {
  const { date, go } = useUI()
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.settings.weekStart)
  const wide = useWide(860)
  const days = weekKeys(date, weekStart).map((key) => ({ key, occ: occOn(tasks, key) }))
  if (!wide) return (
    <div className="page week-list">
      <CalHeader />
      {days.map(({ key, occ }) => (
        <section key={key} className="card">
          <button className="link-head" onClick={() => go('day', key)}>{key === today() ? 'Today' : fmt(key, { weekday: 'long' })} <span>{+key.slice(8)}</span></button>
          {occ.length > 0 && <ul>{occ.map((o) => <Row key={o.task.id} occ={o} />)}</ul>}
          <AddLine day={key} />
        </section>
      ))}
    </div>
  )
  const loose = days.some((d) => d.occ.some((o) => o.task.time === null))
  return (
    <div className="page">
      <section className="card week">
        <CalHeader />
        <div className="week-head">
          <span />
          {days.map(({ key }) => (
            <button key={key} data-today={key === today() || undefined} aria-label={fmt(key, { weekday: 'long', day: 'numeric', month: 'long' })} onClick={() => go('day', key)}>
              {fmt(key, { weekday: 'short' })} <b>{+key.slice(8)}</b>
            </button>
          ))}
        </div>
        {loose && (
          <div className="week-loose">
            <span />
            {days.map(({ key, occ }) => <ul key={key}>{occ.filter((o) => o.task.time === null).map((o) => <Row key={o.task.id} occ={o} />)}</ul>)}
          </div>
        )}
        <TimeGrid dates={days.map((d) => d.key)} hour={50} key={days[0].key} />
      </section>
    </div>
  )
}
