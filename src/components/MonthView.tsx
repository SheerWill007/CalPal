import { useEffect, useMemo, useRef, useState } from 'react'
import { Plus } from 'lucide-react'
import { addDays, fmt, fmtDur, fmtTime, monthKeys, sameMonth, today, type Key } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'
import type { Occ } from '../lib/types'
import { MonthModel } from './MonthModel'
import { Period } from './Period'
import { Swatch, useHatch } from './bits'

export function MonthView() {
  const date = useUI((s) => s.date)
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.settings.weekStart)
  const keys = useMemo(() => monthKeys(date, weekStart), [date, weekStart])
  const days = useMemo(() => keys.map((k) => ({ key: k, occ: occOn(tasks, k) })), [keys, tasks])
  const inMonth = days.filter((d) => sameMonth(d.key, date))
  const all = inMonth.flatMap((d) => d.occ)
  const doneMins = load(all.filter((o) => o.done))
  const mins = load(all)

  // As many tasks per day as the cells have height for.
  const grid = useRef<HTMLElement>(null)
  const [room, setRoom] = useState(3)
  const rows = keys.length / 7
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setRoom(Math.max(2, Math.floor(((e.contentRect.height - 34) / rows - 40) / 22))))
    ro.observe(grid.current!)
    return () => ro.disconnect()
  }, [rows])

  return (
    <div className="month">
      <section className="month-side">
        <header className="title-cell">
          <p className="mono">{date.slice(0, 4)}</p>
          <h1 className="display">{fmt(date, { month: 'long' })}</h1>
          <Period />
        </header>
        <MonthModel />
        <dl className="facts">
          <div><dt>Planned</dt><dd>{mins < 600 ? fmtDur(mins) : `${Math.round(mins / 60)}h`}</dd></div>
          <div><dt>Built</dt><dd>{mins ? Math.round((doneMins / mins) * 100) : 0}%</dd></div>
          <div><dt>Free days</dt><dd>{inMonth.filter((d) => !d.occ.length).length}</dd></div>
        </dl>
      </section>
      <section ref={grid} className="month-grid" aria-label={fmt(date, { month: 'long', year: 'numeric' })} style={{ gridTemplateRows: `auto repeat(${keys.length / 7}, minmax(var(--cell-min), 1fr))` }}>
        {keys.slice(0, 7).map((k) => <div key={k} className="wd mono">{fmt(k, { weekday: 'short' })}</div>)}
        {days.map((d) => <DayCell key={d.key} day={d.key} occ={d.occ} room={room} out={!sameMonth(d.key, date)} />)}
      </section>
    </div>
  )
}

function DayCell({ day, occ, out, room }: { day: Key; occ: Occ[]; out: boolean; room: number }) {
  const hover = useUI((s) => s.hover === day)
  const { go, create } = useUI.getState()
  const [over, setOver] = useState(false)
  const isToday = day === today()
  const mins = load(occ)
  const shown = occ.length > room ? occ.slice(0, room - 1) : occ

  return (
    <div
      className="cell"
      data-out={out || undefined}
      data-today={isToday || undefined}
      data-hover={hover || undefined}
      data-over={over || undefined}
      onPointerEnter={(e) => { if (e.pointerType === 'mouse') useUI.setState({ hover: day }) }}
      onPointerLeave={() => useUI.setState({ hover: null })}
      onClick={() => go('day', day)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('text/calpal')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false)
        const [id, from] = e.dataTransfer.getData('text/calpal').split('|')
        const task = useStore.getState().tasks.find((t) => t.id === id)
        if (task && from !== day) useStore.getState().patchOcc({ task, date: from }, { date: day })
      }}
    >
      <div className="cell-head">
        <button
          className="num"
          data-day={day}
          aria-label={`${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${occ.length ? `${occ.length} ${occ.length === 1 ? 'task' : 'tasks'}, ${fmtDur(mins)}` : 'free'}`}
          onClick={(e) => { e.stopPropagation(); go('day', day) }}
          onKeyDown={(e) => {
            const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
            if (!n) return
            e.preventDefault()
            e.stopPropagation()
            document.querySelector<HTMLElement>(`[data-day="${addDays(day, n)}"]`)?.focus()
          }}
        >
          {+day.slice(8)}
        </button>
        {mins > 0 && <span className="mins mono">{fmtDur(mins)}</span>}
        <button className="add" aria-label={`Add a task on ${fmt(day, { day: 'numeric', month: 'long' })}`} onClick={(e) => { e.stopPropagation(); create({ date: day }) }}><Plus size={15} /></button>
      </div>
      <div className="chips">
        {shown.map((o) => <Chip key={o.task.id} occ={o} />)}
        {occ.length > shown.length && <span className="more">{occ.length - shown.length} more</span>}
      </div>
      <div className="bars" aria-hidden>{occ.slice(0, 5).map((o) => <i key={o.task.id} data-done={o.done || undefined} />)}</div>
    </div>
  )
}

function Chip({ occ }: { occ: Occ }) {
  const { task, date, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const hatch = useHatch(task.project)
  return (
    <button
      className="chip"
      data-done={done || undefined}
      draggable
      title={task.title}
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${task.id}|${date}`); e.dataTransfer.effectAllowed = 'move' }}
      onClick={(e) => { e.stopPropagation(); useUI.getState().edit(occ) }}
    >
      <Swatch hatch={hatch} />
      <span className="chip-title">{task.title}</span>
      {task.time !== null && <time>{fmtTime(task.time, h24)}</time>}
    </button>
  )
}
