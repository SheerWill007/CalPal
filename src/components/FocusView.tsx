import { useMemo, useRef, useState } from 'react'
import { Check, CloudRain, Maximize, Minimize, Volume2, VolumeX, Waves } from 'lucide-react'
import { AMBIENTS, preview } from '../lib/ambient'
import { fmtDur, today, toKey } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { occOn } from '../lib/tasks'
import type { Ambient, Task } from '../lib/types'
import { TowerSheet, type TowerProps } from '../drawing/tower'
import { AddLine, Dot } from './bits'
import { Drawing } from './Drawing'
import { clock, endEarly, leftMs, resetTimer, setTimer, startNow, toggleTimer, useTick } from './useTimer'

const LENGTHS = [15, 25, 45, 60]
const ICON: Record<Ambient, typeof Waves> = { off: VolumeX, rain: CloudRain, waves: Waves, deep: Volume2 }

export function FocusView() {
  const { timer, sessions, tasks, projects, settings, setSettings } = useStore()
  const ended = useUI((s) => s.ended)
  const now = today()
  const running = timer.endsAt !== null
  const started = running || timer.leftMs < timer.minutes * 6e4
  const focus = timer.mode === 'focus'
  const task = tasks.find((t) => t.id === timer.task) ?? null
  const hue = projects.find((p) => p.id === task?.project)?.hatch ?? 'none'
  const mins = sessions.filter((s) => toKey(new Date(s.at)) === now).reduce((n, s) => n + s.min, 0)
  const open = occOn(tasks, now).filter((o) => !o.done)
  const pick = (ambient: Ambient) => { setSettings({ ambient }); if (!running) preview(ambient) }

  return (
    <div className="page focus" data-on={(running && focus) || undefined}>
      <h1 className="sr">Focus</h1>
      <section className="card focus-card">
        <Tower hue={hue} free={focus && !started && !ended} />
        <div className="focus-side">
          {ended ? <Ended {...ended} /> : (
            <>
              {focus ? <Rounds n={timer.round} /> : <p className="eyebrow">Break</p>}
              <Clock />
              {started
                ? <h2>{focus ? task?.title ?? 'Focus' : 'Stand up, look far away, drink some water.'}</h2>
                : focus ? (
                  <>
                    <div className="lengths" role="group" aria-label="Length">{LENGTHS.map((m) => <button key={m} aria-pressed={timer.minutes === m} onClick={() => resetTimer('focus', m)}>{m} min</button>)}</div>
                    {open.length > 0 && (
                      <fieldset className="work-on">
                        <legend>Working on</legend>
                        {open.slice(0, 6).map((o) => (
                          <label key={o.task.id}><input type="radio" name="task" className="sr" checked={timer.task === o.task.id} onChange={() => setTimer({ task: o.task.id })} onClick={() => timer.task === o.task.id && setTimer({ task: null })} />
                            <Dot id={o.task.project} /><span>{o.task.title}</span><Check size={16} strokeWidth={2.6} aria-hidden /></label>
                        ))}
                      </fieldset>
                    )}
                  </>
                ) : <h2>Take a break.</h2>}
              {started && focus && task && task.steps.length > 0 && <Steps task={task} />}
              <div className="focus-go">
                <button className="btn main big" onClick={toggleTimer}>{running ? 'Pause' : started ? 'Resume' : focus ? 'Start' : 'Start the break'}</button>
                {started && focus && <button className="btn big" onClick={endEarly}>End</button>}
                {!focus && <button className="btn big" onClick={() => resetTimer('focus', timer.length)}>Skip</button>}
              </div>
              {started && focus && <div className="park"><AddLine day={null} label="Something on your mind? Park it here" said="Parked. It’s in Tasks, without a date." /></div>}
            </>
          )}
          <footer>
            {focus && !ended && (
              <div className="sounds" role="group" aria-label="Background sound">
                {AMBIENTS.map(([k, name]) => { const Icon = ICON[k]; return <button key={k} aria-pressed={settings.ambient === k} aria-label={k === 'off' ? 'No sound' : name} title={k === 'off' ? 'No sound' : name} onClick={() => pick(k)}><Icon size={17} aria-hidden /></button> })}
              </div>
            )}
            {mins > 0 && <p className="quiet">{fmtDur(mins)} today</p>}
            <Full />
          </footer>
        </div>
      </section>
    </div>
  )
}

function Clock() {
  const timer = useStore((s) => s.timer)
  useTick(250)
  return <p className="clock" role="timer" aria-live="off">{clock(leftMs(timer))}</p>
}

/** The tower for this session. While it stands still its height can be dragged to set the time. */
function Tower({ hue, free }: { hue: TowerProps['hue']; free: boolean }) {
  const { mode, minutes, endsAt, leftMs: left } = useStore((s) => s.timer)
  const sheet = useRef<TowerSheet>(null)
  const drag = useRef<{ y: number; min: number } | null>(null)
  const props = useMemo<TowerProps>(() => ({ minutes, endsAt, leftMs: left, hue, mode, free }), [minutes, endsAt, left, hue, mode, free])
  const near = (e: React.PointerEvent) => free && !!sheet.current?.grabs(e.nativeEvent.offsetX, e.nativeEvent.offsetY)
  return (
    <Drawing
      of={TowerSheet} sheet={sheet} props={props} className="tower"
      label={mode === 'break' ? 'The finished tower with its lights on' : `A tower that gains one storey a minute, ${minutes} in all`}
      onPointerDown={(e) => { if (near(e)) { drag.current = { y: e.clientY, min: minutes }; e.currentTarget.setPointerCapture(e.pointerId) } }}
      onPointerMove={(e) => {
        const d = drag.current
        e.currentTarget.style.cursor = d || near(e) ? 'ns-resize' : ''
        if (!d) return
        const next = Math.min(90, Math.max(5, d.min + Math.round((d.y - e.clientY) / 14) * 5))
        if (next !== minutes) resetTimer('focus', next)
      }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}
    />
  )
}

/** Four rounds, then a longer break. */
function Rounds({ n }: { n: number }) {
  const at = n % 4
  return <p className="eyebrow rounds">Round {at + 1} of 4 <span aria-hidden>{[0, 1, 2, 3].map((i) => <i key={i} data-on={i < at || undefined} data-now={i === at || undefined} />)}</span></p>
}

function Steps({ task }: { task: Task }) {
  const save = useStore((s) => s.saveTask)
  return (
    <ul className="focus-steps" aria-label="Steps">
      {task.steps.map((s) => (
        <li key={s.id}><label><input type="checkbox" checked={s.done} onChange={() => save({ ...task, steps: task.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })} /><span data-done={s.done || undefined}>{s.text}</span></label></li>
      ))}
    </ul>
  )
}

/** What happens when the time is up: say so, tick the task off, rest or carry on. */
function Ended({ min, task: id }: { min: number; task: string | null }) {
  const { tasks, toggle, timer } = useStore()
  const [asked, setAsked] = useState(false)
  const now = today()
  const occ = occOn(tasks, now).find((o) => o.task.id === id)
  const asking = occ && !occ.done && !asked
  return (
    <div className="ended">
      <p className="eyebrow">Topped out</p>
      <h2>{min} minutes done.</h2>
      {asking ? (
        <>
          <p>Is “{occ.task.title}” finished?</p>
          <div className="focus-go"><button className="btn main big" onClick={() => { toggle(occ); setAsked(true); setTimer({ task: null }) }}>Yes, tick it off</button><button className="btn big" onClick={() => setAsked(true)}>Not yet</button></div>
        </>
      ) : (
        <>
          <p>{timer.minutes > 5 ? 'Four rounds. You’ve earned a longer break.' : 'Rest a little. The next round goes better for it.'}</p>
          <div className="focus-go"><button className="btn main big" onClick={() => startNow('break', timer.minutes)}>{timer.minutes} min break</button><button className="btn big" onClick={() => startNow('focus', timer.length)}>Another round</button></div>
        </>
      )}
    </div>
  )
}

function Full() {
  const [on, setOn] = useState(!!document.fullscreenElement)
  if (!document.fullscreenEnabled) return null
  return (
    <button className="round" aria-label={on ? 'Leave full screen' : 'Full screen'} title={on ? 'Leave full screen' : 'Full screen'} onClick={() => {
      const done = () => setOn(!!document.fullscreenElement)
      void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).then(done, done)
    }}>{on ? <Minimize size={17} /> : <Maximize size={17} />}</button>
  )
}
