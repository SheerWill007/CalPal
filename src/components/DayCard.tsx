import { Play, Pause } from 'lucide-react'
import { fmt, fmtRelative, today } from '../lib/date'
import { sharedToken, useStore, useUI } from '../lib/store'
import { occOn, overdue } from '../lib/tasks'
import { AddLine } from './bits'
import { Row } from './Row'
import { clock, leftMs, toggleTimer, useTick } from './useTimer'

/** Unfinished tasks from earlier days, with one button to bring them along. */
export function Late() {
  const tasks = useStore((s) => s.tasks)
  const carry = useStore((s) => s.carry)
  const late = overdue(tasks, today())
  if (!late.length || sharedToken) return null
  return (
    <div className="late">
      <span>{late.length === 1 ? `“${late[0].title}” is unfinished` : `${late.length} unfinished from earlier`}</span>
      <button onClick={() => carry(late.map((t) => t.id), today())}>Move to today</button>
    </div>
  )
}

/** The chosen day beside the calendar. */
export function DayCard() {
  const date = useUI((s) => s.date)
  const go = useUI((s) => s.go)
  const occ = occOn(useStore((s) => s.tasks), date)
  const done = occ.filter((o) => o.done).length
  const near = fmtRelative(date)
  return (
    <section className="card day-card" aria-label="Chosen day">
      <header>
        <h2>{/^(Today|Tomorrow|Yesterday)$/.test(near) ? near : fmt(date, { weekday: 'long' })}</h2>
        <p>{fmt(date, { ...(/day$/.test(near) && near.length < 10 ? { weekday: 'long' } : {}), day: 'numeric', month: 'long' })}</p>
      </header>
      {occ.length > 0 && <div className="progress" role="img" aria-label={`${done} of ${occ.length} done`}><i style={{ width: `${(done / occ.length) * 100}%` }} /></div>}
      {date === today() && <Late />}
      {occ.length > 0 ? <ul>{occ.map((o) => <Row key={o.task.id} occ={o} />)}</ul> : <p className="quiet">Nothing planned.</p>}
      <AddLine day={date} />
      <button className="link" onClick={() => go('day', date)}>Open day</button>
    </section>
  )
}

export function TimerCard() {
  const timer = useStore((s) => s.timer)
  const go = useUI((s) => s.go)
  useTick(1000)
  const left = leftMs(timer)
  const part = 1 - left / (timer.minutes * 6e4)
  return (
    <section className="card timer-card" aria-label="Focus timer">
      <button className="timer-open" onClick={() => go('focus')}><span>{timer.mode === 'focus' ? 'Focus' : 'Break'}</span><b>{clock(left)}</b></button>
      <button className="play" aria-label={timer.endsAt ? 'Pause' : 'Start'} onClick={toggleTimer} style={{ '--p': part } as React.CSSProperties}>
        {timer.endsAt ? <Pause size={19} fill="currentColor" strokeWidth={0} /> : <Play size={19} fill="currentColor" strokeWidth={0} />}
      </button>
    </section>
  )
}
