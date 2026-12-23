import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { addDays, fmt, fmtDur, monthKeys, sameMonth, today, type Key } from '../lib/date'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'
import type { Occ } from '../lib/types'
import { Dot, useProject } from './bits'
import { CalHeader } from './CalHeader'
import { DayCard, TimerCard } from './DayCard'
import { MonthModel } from './MonthModel'

export function MonthView() {
  const date = useUI((s) => s.date)
  const model = useUI((s) => s.model)
  return (
    <div className="page with-side">
      <section className="card cal">
        <CalHeader />
        {model ? <Model date={date} /> : <Grid date={date} />}
      </section>
      <aside><DayCard />{!sharedToken && <TimerCard />}</aside>
    </div>
  )
}

/** Planned and finished tasks as storeys, taller for longer. */
function Model({ date }: { date: Key }) {
  const tasks = useStore((s) => s.tasks)
  const projects = useStore((s) => s.projects)
  const go = useUI((s) => s.go)
  const day = useCallback((k: Key) => {
    const occ = occOn(tasks, k)
    return {
      storeys: occ.map((o) => ({ hue: projects.find((p) => p.id === o.task.project)?.hatch ?? 'none' as const, h: Math.max(0.12, (o.task.dur / 30) * 0.17), done: o.done })),
      note: `${fmt(k, { day: 'numeric', month: 'short' })}: ${occ.length ? `${occ.length} ${occ.length === 1 ? 'task' : 'tasks'}, ${fmtDur(load(occ))}` : 'free'}`,
    }
  }, [tasks, projects])
  return <MonthModel month={date} day={day} chosen={date} onPick={(k) => go('month', k)} onOpen={(k) => go('day', k)} legend label={`${fmt(date, { month: 'long' })} as a model, one tower for each day. The Month view has the same tasks as a list.`} />
}

function Grid({ date }: { date: Key }) {
  const tasks = useStore((s) => s.tasks)
  const weekStart = useStore((s) => s.settings.weekStart)
  const month = date.slice(0, 7)
  const keys = useMemo(() => monthKeys(`${month}-01`, weekStart), [month, weekStart])
  const days = useMemo(() => keys.map((k) => ({ day: k, occ: occOn(tasks, k) })), [keys, tasks])
  const rows = keys.length / 7
  const ref = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(2)
  useEffect(() => { // two titles where they fit, one where they don't
    const ro = new ResizeObserver(([e]) => setRoom((e.contentRect.height - 30) / rows > 98 ? 2 : 1))
    ro.observe(ref.current!)
    return () => ro.disconnect()
  }, [rows])
  return (
    <div ref={ref} className="grid" role="group" aria-label={fmt(date, { month: 'long', year: 'numeric' })} style={{ gridTemplateRows: `30px repeat(${rows}, minmax(var(--cell), 1fr))` }}>
      {keys.slice(0, 7).map((k) => <span key={k} className="wd">{fmt(k, { weekday: 'short' })}</span>)}
      {days.map((d) => <Cell key={d.day} {...d} room={room} out={!sameMonth(d.day, date)} chosen={d.day === date} />)}
    </div>
  )
}

function Cell({ day, occ, room, out, chosen }: { day: Key; occ: Occ[]; room: number; out: boolean; chosen: boolean }) {
  const go = useUI((s) => s.go)
  const [over, setOver] = useState(false)
  // Unfinished first, since that is what you still have to act on.
  const shown = [...occ].sort((a, b) => Number(a.done) - Number(b.done)).slice(0, room)
  return (
    <div
      className="cell" data-out={out || undefined} data-chosen={chosen || undefined} data-today={day === today() || undefined} data-over={over || undefined}
      onClick={() => go('month', day)}
      onDoubleClick={() => go('day', day)}
      onDragOver={(e) => { if (e.dataTransfer.types.includes('text/calpal')) { e.preventDefault(); setOver(true) } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => {
        setOver(false)
        const [id, from] = e.dataTransfer.getData('text/calpal').split('|')
        const task = useStore.getState().tasks.find((t) => t.id === id)
        if (task && from !== day) useStore.getState().patchOcc({ task, date: from }, { date: day })
      }}
    >
      <button
        className="num" data-day={day} aria-current={day === today() ? 'date' : undefined} aria-pressed={chosen}
        aria-label={`${fmt(day, { weekday: 'long', day: 'numeric', month: 'long' })}, ${occ.length ? `${occ.length} ${occ.length === 1 ? 'task' : 'tasks'}` : 'free'}`}
        onKeyDown={(e) => {
          const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key]
          if (!n) return
          e.preventDefault()
          e.stopPropagation()
          const to = addDays(day, n)
          go('month', to)
          setTimeout(() => document.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus(), 30)
        }}
      >{+day.slice(8)}</button>
      <div className="chips">
        {shown.map((o) => <Chip key={o.task.id} occ={o} solo={occ.length === 1} />)}
        {occ.length > room && <small>{occ.length - room} more</small>}
      </div>
      <div className="dots" aria-hidden>{occ.slice(0, 3).map((o) => <Dot key={o.task.id} id={o.task.project} />)}</div>
    </div>
  )
}

function Chip({ occ: o, solo }: { occ: Occ; solo: boolean }) {
  const project = useProject(o.task.project)
  return (
    <button
      className={`chip c-${project?.hatch ?? 'none'}`} data-done={o.done || undefined} data-solo={solo || undefined} title={o.task.title} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${o.task.id}|${o.date}`); e.dataTransfer.effectAllowed = 'move' }}
      onClick={(e) => { e.stopPropagation(); useUI.getState().edit(o) }}
    ><span>{o.task.title}</span></button>
  )
}
