import { useState } from 'react'
import { Plus } from 'lucide-react'
import { addDays, fmtDur, fmtRelative, fmtTime, today, type Key } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { blankTask, occursOn } from '../lib/tasks'
import type { Hatch, Occ, Task } from '../lib/types'
import { Seg, Swatch, Tick, useHatch } from './bits'

type Show = 'open' | 'loose' | 'done'

/** A repeat appears once, on its next day still to do. */
function nextOcc(t: Task, now: Key): Occ {
  if (t.repeat === 'none' || !t.date) return { task: t, date: t.date ?? now, done: t.done }
  for (let i = 0, d = t.date > now ? t.date : now; i < 62; i++, d = addDays(d, 1))
    if (occursOn(t, d) && !t.doneOn.includes(d)) return { task: t, date: d, done: false }
  return { task: t, date: t.date, done: false }
}

export function BoardView() {
  const { tasks, projects } = useStore()
  const [show, setShow] = useState<Show>('open')
  const now = today()
  const cards = tasks
    .map((t) => nextOcc(t, now))
    .filter((o) => (show === 'done' ? o.done : !o.done && (show === 'open' || o.task.date === null)))
    .sort((a, b) => {
      const k = (o: Occ) => `${o.task.date ? o.date : '9999'} ${String(o.task.time ?? 9999).padStart(4, '0')}`
      return show === 'done' ? k(b).localeCompare(k(a)) : k(a).localeCompare(k(b))
    })
  const known = new Set(projects.map((p) => p.id))
  const loose = cards.filter((o) => !o.task.project || !known.has(o.task.project))
  const columns: { id: string | null; name: string; hatch?: Hatch; cards: Occ[] }[] = [
    ...projects.map((p) => ({ ...p, cards: cards.filter((o) => o.task.project === p.id) })),
    ...(loose.length || !projects.length ? [{ id: null, name: 'No project', cards: loose }] : []),
  ]

  return (
    <div className="board">
      <header className="bar">
        <div className="title-cell"><h1 className="display">Board</h1></div>
        <div className="bar-tools">
          <Seg<Show> label="Show" value={show} onChange={setShow} options={[['open', 'Open'], ['loose', 'Unscheduled'], ['done', 'Done']]} />
        </div>
      </header>
      <div className="columns">
        {columns.map((c) => <Column key={c.id ?? 'none'} {...c} show={show} />)}
      </div>
    </div>
  )
}

function Column({ id, name, hatch, cards, show }: { id: string | null; name: string; hatch?: Hatch; cards: Occ[]; show: Show }) {
  const saveTask = useStore((s) => s.saveTask)
  const [over, setOver] = useState(false)
  const [text, setText] = useState('')
  const [limit, setLimit] = useState(12)
  return (
    <section
      className="column"
      aria-label={name}
      data-over={over || undefined}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('text/calpal')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false) }}
      onDrop={(e) => {
        setOver(false)
        const t = useStore.getState().tasks.find((t) => t.id === e.dataTransfer.getData('text/calpal').split('|')[0])
        if (t) saveTask({ ...t, project: id })
      }}
    >
      <header>
        <i className={`plate h-${hatch ?? 'none'}`} aria-hidden />
        <h2>{name}</h2>
        <span className="mono">{cards.length} {cards.length === 1 ? 'task' : 'tasks'}{cards.length > 0 && `, ${fmtDur(cards.reduce((n, o) => n + o.task.dur, 0))}`}</span>
      </header>
      <ul>
        {cards.slice(0, limit).map((o) => <Card key={o.task.id} occ={o} />)}
        {cards.length === 0 && <li className="quiet">{show === 'done' ? 'Nothing finished yet.' : show === 'loose' ? 'Nothing waiting.' : 'All clear.'}</li>}
      </ul>
      {cards.length > limit && <button className="btn" onClick={() => setLimit(limit + 24)}>Show {Math.min(24, cards.length - limit)} more</button>}
      {show !== 'done' && (
        <form onSubmit={(e) => {
          e.preventDefault()
          if (!text.trim()) return
          saveTask(blankTask({ title: text.trim(), project: id }))
          setText('')
        }}>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Add for later" aria-label={`Add an unscheduled task to ${name}`} />
          <button className="icon" aria-label="Add"><Plus size={16} /></button>
        </form>
      )}
    </section>
  )
}

function Card({ occ }: { occ: Occ }) {
  const { task, date, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const hatch = useHatch(task.project)
  const late = !done && task.date !== null && date < today()
  return (
    <li
      className="card"
      data-done={done || undefined}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${task.id}|${date}`); e.dataTransfer.effectAllowed = 'move' }}
    >
      <Tick occ={occ} />
      <button onClick={() => useUI.getState().edit(task.date ? occ : task)}>
        <span className="card-title">{task.flag && <i className="flag" aria-label="Priority" />}{task.title}</span>
        {task.notes && <span className="card-notes">{task.notes}</span>}
        {task.steps.length > 0 && (
          <span className="floors" role="img" aria-label={`${task.steps.filter((s) => s.done).length} of ${task.steps.length} steps done`}>
            {task.steps.map((s) => <i key={s.id} data-done={s.done || undefined} />)}
          </span>
        )}
        <span className="card-meta mono" data-late={late || undefined}>
          {task.date ? `${fmtRelative(date)}${task.time !== null ? ` ${fmtTime(task.time, h24)}` : ''}` : 'Unscheduled'}
          <span>{fmtDur(task.dur)}</span>
        </span>
      </button>
      <Swatch hatch={hatch} />
    </li>
  )
}
