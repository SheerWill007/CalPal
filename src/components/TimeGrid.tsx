import { useEffect, useRef, useState } from 'react'
import { fmt, fmtDur, fmtTime, nowMinutes, today, type Key } from '../lib/date'
import { sharedToken, useStore, useUI } from '../lib/store'
import { lanes, occOn } from '../lib/tasks'
import type { Occ } from '../lib/types'
import { Swatch, Tick, useHatch, useProjectName } from './bits'

type Mode = 'create' | 'move' | 'size'
interface Drag { mode: Mode; occ?: Occ; date: Key; start: number; dur: number; grab: number; x: number; y: number; live: boolean }
const SNAP = 15
const snap = (m: number) => Math.round(m / SNAP) * SNAP
const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n))

/** Hours down, days across. Drag empty space to add, a block to move it, its lower edge to resize. */
export function TimeGrid({ dates, hour }: { dates: Key[]; hour: number }) {
  const tasks = useStore((s) => s.tasks)
  const h24 = useStore((s) => s.settings.h24)
  const scroller = useRef<HTMLDivElement>(null)
  const cols = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<Drag | null>(null)
  const dragRef = useRef<Drag | null>(null)
  const justDragged = useRef(false)
  const [now, setNow] = useState(nowMinutes)
  const px = hour / 60

  useEffect(() => {
    const id = setInterval(() => setNow(nowMinutes()), 20000)
    // Open on the first block, or later if that would push "now" off screen.
    const starts = dates.flatMap((d) => occOn(tasks, d).flatMap((o) => o.task.time ?? []))
    const first = Math.min(540, ...starts) - 30
    const el = scroller.current!
    const latest = nowMinutes() + 75 - el.clientHeight / px
    el.scrollTop = (dates.includes(today()) ? Math.max(first, latest) : first) * px
    return () => clearInterval(id)
  }, []) // eslint-disable-line

  const locate = (x: number, y: number) => {
    const els = [...cols.current!.children] as HTMLElement[]
    let i = els.findIndex((el) => x < el.getBoundingClientRect().right)
    if (i < 0) i = els.length - 1
    return { date: dates[i], min: (y - els[i].getBoundingClientRect().top) / px }
  }

  const begin = (e: React.PointerEvent, mode: Mode, occ?: Occ) => {
    if (e.button !== 0 || e.pointerType === 'touch' || sharedToken) return
    e.stopPropagation()
    const at = locate(e.clientX, e.clientY)
    const d: Drag = occ
      ? { mode, occ, date: occ.date, start: occ.task.time!, dur: occ.task.dur, grab: at.min - occ.task.time!, x: e.clientX, y: e.clientY, live: false }
      : { mode, date: at.date, start: clamp(Math.floor(at.min / SNAP) * SNAP, 0, 1425), dur: SNAP, grab: 0, x: e.clientX, y: e.clientY, live: false }
    const origin = d.start
    dragRef.current = d

    const put = (n: Drag | null) => { dragRef.current = n; setDrag(n) }
    const move = (ev: PointerEvent) => {
      const c = dragRef.current
      if (!c || (!c.live && Math.hypot(ev.clientX - c.x, ev.clientY - c.y) < 5)) return
      const p = locate(ev.clientX, ev.clientY)
      const next = { ...c, live: true }
      if (mode === 'move') {
        next.date = p.date
        next.start = clamp(snap(p.min - c.grab), 0, 1440 - Math.min(c.dur, 1440))
      } else if (mode === 'size') next.dur = clamp(snap(p.min) - c.start, SNAP, 1440 - c.start)
      else {
        const m = clamp(snap(p.min), 0, 1440)
        next.start = Math.min(origin, m)
        next.dur = Math.max(SNAP, Math.abs(m - origin))
      }
      put(next)
    }
    const stop = (commit: boolean) => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
      window.removeEventListener('pointercancel', cancel)
      window.removeEventListener('keydown', esc, true)
      const c = dragRef.current
      put(null)
      if (!c?.live) return
      justDragged.current = true
      setTimeout(() => { justDragged.current = false })
      if (!commit) return
      if (mode === 'create') useUI.getState().create({ date: c.date, time: c.start, dur: c.dur })
      else if (c.date !== occ!.date || c.start !== occ!.task.time || c.dur !== occ!.task.dur)
        useStore.getState().patchOcc(occ!, { date: c.date, time: c.start, dur: c.dur })
    }
    const up = () => stop(true)
    const cancel = () => stop(false)
    const esc = (ev: KeyboardEvent) => { if (ev.key === 'Escape') { ev.stopPropagation(); stop(false) } }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
    window.addEventListener('pointercancel', cancel)
    window.addEventListener('keydown', esc, true)
  }

  return (
    <div className="tg" ref={scroller} data-dragging={drag?.mode}>
      <div className="tg-in" style={{ height: hour * 24, '--hour': `${hour}px` } as React.CSSProperties}>
        <div className="tg-hours mono" aria-hidden>
          {Array.from({ length: 23 }, (_, i) => <span key={i} style={{ top: (i + 1) * hour }}>{fmtTime((i + 1) * 60, h24)}</span>)}
        </div>
        <div className="tg-cols" ref={cols}>
          {dates.map((d) => {
            const occ = occOn(tasks, d).filter((o) => o.task.time !== null)
            const pos = lanes(occ)
            return (
              <div
                key={d}
                className="tg-col"
                data-today={d === today() || undefined}
                aria-label={fmt(d, { weekday: 'long', day: 'numeric', month: 'long' })}
                role="group"
                onPointerDown={(e) => begin(e, 'create')}
                onClick={(e) => { // touch scrolls by dragging, so a tap adds instead
                  if (e.target === e.currentTarget && (e.nativeEvent as PointerEvent).pointerType === 'touch')
                    useUI.getState().create({ date: d, time: Math.floor(locate(e.clientX, e.clientY).min / 30) * 30 })
                }}
                onDoubleClick={(e) => { if (e.target === e.currentTarget) useUI.getState().create({ date: d, time: Math.floor(locate(e.clientX, e.clientY).min / 30) * 30 }) }}
                onDragOver={(e) => { if (e.dataTransfer.types.includes('text/calpal')) e.preventDefault() }}
                onDrop={(e) => {
                  const [id, from] = e.dataTransfer.getData('text/calpal').split('|')
                  const task = useStore.getState().tasks.find((t) => t.id === id)
                  if (task) useStore.getState().patchOcc({ task, date: from }, { date: d, time: clamp(snap(locate(e.clientX, e.clientY).min), 0, 1440 - task.dur) })
                }}
              >
                {occ.map((o) => (
                  <Block
                    key={o.task.id}
                    occ={o}
                    px={px}
                    {...pos.get(o)!}
                    ghost={!!drag?.live && drag.occ?.task.id === o.task.id && drag.occ.date === o.date}
                    begin={begin}
                    open={() => { if (!justDragged.current) useUI.getState().edit(o) }}
                  />
                ))}
                {drag?.live && drag.date === d && (
                  <div className="draft" style={{ top: drag.start * px, height: drag.dur * px }}>
                    <b>{drag.occ?.task.title ?? 'New task'}</b>
                    <span className="mono">{fmtTime(drag.start, h24)}–{fmtTime(drag.start + drag.dur, h24)} · {fmtDur(drag.dur)}</span>
                  </div>
                )}
                {d === today() && <div className="now" style={{ top: now * px }}><span className="mono">{fmtTime(now, h24)}</span></div>}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

function Block({ occ, px, lane, of, ghost, begin, open }: {
  occ: Occ; px: number; lane: number; of: number; ghost: boolean
  begin: (e: React.PointerEvent, m: Mode, o: Occ) => void; open: () => void
}) {
  const { task, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const hatch = useHatch(task.project)
  const project = useProjectName(task.project)
  const height = Math.max(task.dur * px, 22)
  const nudge = (e: React.KeyboardEvent) => {
    const n = { ArrowUp: -SNAP, ArrowDown: SNAP }[e.key]
    if (!n || !e.altKey) return
    e.preventDefault()
    useStore.getState().patchOcc(occ, { time: clamp(task.time! + n, 0, 1440 - task.dur) })
  }
  return (
    <div
      className="block"
      data-done={done || undefined}
      data-ghost={ghost || undefined}
      data-size={height < 40 ? 's' : height < 58 ? 'm' : 'l'}
      style={{ top: task.time! * px, height, left: `${(lane / of) * 100}%`, width: `${100 / of}%` }}
      onPointerDown={(e) => begin(e, 'move', occ)}
    >
      <Swatch hatch={hatch} />
      <Tick occ={occ} />
      <button className="block-body" onClick={open} onKeyDown={nudge}>
        <span className="block-title">{task.flag && <i className="flag" aria-label="Priority" />}{task.title}</span>
        <span className="block-meta">
          {fmtTime(task.time!, h24)}–{fmtTime(task.time! + task.dur, h24)}{project && `, ${project}`}
          {task.steps.length > 0 && `, ${task.steps.filter((s) => s.done).length}/${task.steps.length} steps`}
        </span>
      </button>
      <i className="grip" onPointerDown={(e) => begin(e, 'size', occ)} aria-hidden />
    </div>
  )
}
