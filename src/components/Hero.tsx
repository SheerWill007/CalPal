import { useMemo, useRef } from 'react'
import { ChevronLeft, ChevronRight, Flame, Play, Share } from 'lucide-react'
import { shareDay, useAccount } from '../lib/account'
import { advice, floorId, nextUp } from '../lib/build'
import { addDays, fmt, fmtDur, fmtRelative, fmtTime, nowMinutes, today, type Key } from '../lib/date'
import { play } from '../lib/extras'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, overdue } from '../lib/tasks'
import type { Occ } from '../lib/types'
import { SiteSheet, type SiteProps } from '../drawing/site'
import { Drawing } from './Drawing'
import { useBuilt } from './useBuilt'
import { focusOn } from './useTimer'

const land = () => { if (useStore.getState().settings.sound) play('land') }

/** The day as a building site: finished things are storeys, the rest is still dashed. */
export function Site({ date, occ, point = null }: { date: Key; occ: Occ[]; point?: string | null }) {
  const { built } = useBuilt()
  const projects = useStore((s) => s.projects)
  const goal = useStore((s) => s.settings.goal)
  const sheet = useRef<SiteSheet>(null)
  const props = useMemo<SiteProps>(() => ({
    floors: built.get(date) ?? [],
    waiting: occ.filter((o) => !o.done).map((o) => ({ id: floorId(o), hue: projects.find((p) => p.id === o.task.project)?.hatch ?? 'none', title: o.task.title })),
    goal, point, onLand: land,
    past: [1, 2, 3, 4, 5, 6].map((n) => { const day = addDays(date, -n); return { day, label: fmtRelative(day) === 'Yesterday' ? 'Yesterday' : fmt(day, { weekday: 'long' }), hues: (built.get(day) ?? []).map((f) => f.hue) } }),
  }), [built, occ, projects, goal, point, date])
  return (
    <Drawing
      of={SiteSheet} sheet={sheet} props={props} className="site"
      label={`${props.floors.length} finished, drawn as storeys of a building. ${props.waiting.length} still to do.`}
      onPointerMove={(e) => sheet.current?.look3((e.nativeEvent.offsetX / e.currentTarget.clientWidth) * 2 - 1)}
      onPointerLeave={() => sheet.current?.look3(0)}
    />
  )
}

export function Hero({ date, occ }: { date: Key; occ: Occ[] }) {
  const { tasks, settings, timer } = useStore()
  const go = useUI((s) => s.go)
  const online = useAccount((s) => s.state === 'in')
  const { built, run } = useBuilt()
  const now = today()
  const here = date === now
  const near = fmtRelative(date)
  const named = ['Today', 'Tomorrow', 'Yesterday'].includes(near)
  const open = occ.filter((o) => !o.done)
  const done = occ.length - open.length
  const floors = built.get(date)?.length ?? 0
  const next = here ? nextUp(tasks, now, nowMinutes()) : null
  const late = overdue(tasks, now).length
  const step = advice({ open: open.length, done, late, planned: settings.planned === now, wrapped: settings.wrapped === now, hour: new Date().getHours() })
  const flow = (kind: 'plan' | 'wrap', day = date) => useUI.setState({ flow: { kind, day } })

  const status = here && step === 'rest' && settings.wrapped === now ? 'Day wrapped up'
    : occ.length ? (date > now ? `${occ.length} planned, ${fmtDur(load(occ))}` : `${done} of ${occ.length} done`) : date < now && floors ? `${floors} finished` : 'Nothing planned yet'

  return (
    <section className="card hero" aria-label="The day">
      <Site date={date} occ={occ} point={next && floorId(next)} />
      <div className="hero-text">
        <header>
          <h1>{named ? near : fmt(date, { weekday: 'long' })}</h1>
          <p>{fmt(date, { ...(named && { weekday: 'long' }), day: 'numeric', month: 'long' })}</p>
          <div className="period">
            <button className="round" aria-label="Previous day" onClick={() => go('day', addDays(date, -1))}><ChevronLeft size={18} /></button>
            <button className="round" aria-label="Next day" onClick={() => go('day', addDays(date, 1))}><ChevronRight size={18} /></button>
            {!here && <button className="pill" onClick={() => go('day', now)}>Today</button>}
            {!sharedToken && online && <button className="round" aria-label="Share this day" title="Share this day" onClick={() => shareDay(date)}><Share size={16} /></button>}
          </div>
        </header>

        <div className="hero-status">
          <h2>{status}</h2>
          {occ.length > 0 && <div className="segments" role="img" aria-label={`${done} of ${occ.length} done`}>{occ.map((o) => <Segment key={floorId(o)} occ={o} />)}</div>}
          {here && !sharedToken && (
            step === 'focus' && next ? <p>Next: <b>{next.task.title}</b>{next.task.time !== null && `, ${fmtTime(next.task.time, settings.h24)}`}</p>
            : step === 'plan' ? <p>{late ? `${late} left over from earlier. ` : ''}Choose what matters, then start.</p>
            : step === 'wrap' ? <p>{open.length ? `${open.length} still open. Move them on and call it a day.` : 'Everything on your list is done.'}</p>
            : <p>Nothing left to do. Enjoy your evening.</p>
          )}
        </div>

        {!sharedToken && date >= now && (
          <div className="actions">
            {here && timer.endsAt ? <button className="btn main" onClick={() => go('focus')}>Back to focus</button>
              : here && step === 'focus' && next ? <button className="btn main" onClick={() => focusOn(next.task.id)}><Play size={15} fill="currentColor" strokeWidth={0} aria-hidden />Start focus</button>
              : here && step === 'wrap' ? <button className="btn main" onClick={() => flow('wrap')}>Wrap up the day</button>
              : here && step === 'plan' ? <button className="btn main" onClick={() => flow('plan')}>Plan my day</button> : null}
            {here && step === 'focus' && <button className="btn" onClick={() => flow('plan')}>Plan my day</button>}
            {here && step === 'rest' && <button className="btn" onClick={() => flow('plan', addDays(now, 1))}>Plan tomorrow</button>}
            {!here && <button className={occ.length ? 'btn' : 'btn main'} onClick={() => flow('plan')}>Plan this day</button>}
          </div>
        )}

        {here && !sharedToken && (
          <p className="streak" data-lit={run.today || undefined}>
            <Flame size={17} aria-hidden />
            <span>{run.now === 0 ? 'Finish one thing to start a streak' : run.holding && !run.today ? `${run.now} days in a row. One thing today keeps it going.` : `${run.now} ${run.now === 1 ? 'day' : 'days in a row'}`}</span>
          </p>
        )}
      </div>
    </section>
  )
}

function Segment({ occ }: { occ: Occ }) {
  const hatch = useStore((s) => s.projects.find((p) => p.id === occ.task.project)?.hatch ?? 'none')
  return <i className={`c-${hatch}`} data-done={occ.done || undefined} />
}
