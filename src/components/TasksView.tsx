import { useState } from 'react'
import { addDays, today, type Key } from '../lib/date'
import { useStore } from '../lib/store'
import { occursOn } from '../lib/tasks'
import type { Occ, Task } from '../lib/types'
import { AddLine, Dot } from './bits'
import { Row } from './Row'

/** A repeat appears once, on its next day still to do. */
function nextOcc(t: Task, now: Key): Occ {
  if (t.repeat === 'none' || !t.date) return { task: t, date: t.date ?? now, done: t.done }
  for (let i = 0, d = t.date > now ? t.date : now; i < 62; i++, d = addDays(d, 1))
    if (occursOn(t, d) && !t.doneOn.includes(d)) return { task: t, date: d, done: false }
  return { task: t, date: t.date, done: false }
}

/** Everything still to do, in the order it comes up. */
export function TasksView() {
  const { tasks, projects, carry } = useStore()
  const [only, setOnly] = useState<string | null>(null)
  const [old, setOld] = useState(false)
  const now = today()
  const all = tasks.map((t) => nextOcc(t, now)).filter((o) => !only || o.task.project === only)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.task.time ?? 1441) - (b.task.time ?? 1441))
  const open = all.filter((o) => !o.done)
  const dated = open.filter((o) => o.task.date)
  const week = addDays(now, 7)
  const groups: [string, Occ[]][] = [
    ['Earlier', dated.filter((o) => o.date < now)],
    ['Today', dated.filter((o) => o.date === now)],
    ['Next 7 days', dated.filter((o) => o.date > now && o.date <= week)],
    ['Later', dated.filter((o) => o.date > week)],
    ['No date', open.filter((o) => !o.task.date)],
  ]
  const done = all.filter((o) => o.done).reverse()
  const tag = projects.find((p) => p.id === only)

  return (
    <div className="page narrow">
      <header className="page-head"><h1>Tasks</h1></header>
      {projects.length > 0 && (
        <div className="filters" role="group" aria-label="Project">
          <button aria-pressed={!only} onClick={() => setOnly(null)}>All</button>
          {projects.map((p) => <button key={p.id} aria-pressed={only === p.id} onClick={() => setOnly(only === p.id ? null : p.id)}><Dot id={p.id} />{p.name}</button>)}
        </div>
      )}
      <section className="card"><AddLine day={null} label={tag ? `Add a task, like “Call Sam friday #${tag.name.toLowerCase().replace(/\s+/g, '')}”` : 'Add a task, like “Call Sam friday 3pm”'} /></section>
      {groups.filter(([, g]) => g.length).map(([name, g]) => (
        <section key={name} className="card">
          <h2>{name}{name === 'Earlier' && <button onClick={() => carry(g.filter((o) => o.task.repeat === 'none').map((o) => o.task.id), now)}>Move to today</button>}</h2>
          <ul>{g.map((o) => <Row key={o.task.id} occ={o} dated={name !== 'Today'} />)}</ul>
        </section>
      ))}
      {open.length === 0 && <p className="quiet centre">All done.</p>}
      {done.length > 0 && <button className="link" aria-expanded={old} onClick={() => setOld(!old)}>{old ? 'Hide finished' : 'Show finished'}</button>}
      {old && <section className="card"><ul>{done.slice(0, 60).map((o) => <Row key={o.task.id} occ={o} dated />)}</ul></section>}
    </div>
  )
}
