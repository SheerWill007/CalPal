import { Pause, Play, RotateCcw } from 'lucide-react'
import { addDays, fmt, fmtDur, fmtTime, today, toKey } from '../lib/date'
import { useStore } from '../lib/store'
import { occOn, streak } from '../lib/tasks'
import { FocusScene } from './FocusScene'
import { Seg } from './bits'
import { calm } from '../lib/iso'
import { clock, leftMs, resetTimer, setTimer, toggleTimer, useTick } from './useTimer'

export function FocusView() {
  const { timer, sessions, tasks, settings } = useStore()
  useTick(calm() ? 1000 : 60)
  const left = leftMs(timer)
  const running = timer.endsAt !== null
  const started = running || left < timer.minutes * 6e4
  const now = today()
  const byDay = (d: string) => sessions.filter((s) => toKey(new Date(s.at)) === d)
  const todays = byDay(now)
  const week = Array.from({ length: 7 }, (_, i) => addDays(now, i - 6)).map((d) => ({ d, min: byDay(d).reduce((n, s) => n + s.min, 0) }))
  const most = Math.max(60, ...week.map((w) => w.min))
  const open = occOn(tasks, now).filter((o) => !o.done)
  const recent = [...sessions].sort((a, b) => b.at - a.at).slice(0, 5)
  const nameOf = (id: string | null) => tasks.find((t) => t.id === id)?.title ?? 'Focus'

  return (
    <div className="focus">
      <section className="focus-scene crop">
        <FocusScene
          minutes={timer.minutes}
          built={timer.minutes - left / 6e4}
          running={running}
          done={todays.length}
          locked={started}
          onChange={(m) => { if (m !== timer.minutes) resetTimer(timer.mode, m) }}
        />
        <p className="model-scale">1 floor = 1 min{!started && <span> · set the height to set the time</span>}</p>
      </section>
      <section className="focus-panel">
        <header>
          <h1 className="sr">Focus timer</h1>
          <Seg label="Timer" value={timer.mode} options={[['focus', 'Focus'], ['break', 'Break']]} onChange={(m) => resetTimer(m, m === 'focus' ? 25 : 5)} />
        </header>
        <p className="clock" role="timer" aria-live="off">{clock(left)}</p>
        <div className="presets">
          {(timer.mode === 'focus' ? [15, 25, 45, 60] : [5, 10, 15, 20]).map((m) => (
            <button key={m} aria-pressed={timer.minutes === m} disabled={started} onClick={() => resetTimer(timer.mode, m)}>{m} min</button>
          ))}
        </div>
        <label className="field">
          <span>Working on</span>
          <select value={timer.task ?? ''} onChange={(e) => setTimer({ task: e.target.value || null })}>
            <option value="">Nothing in particular</option>
            {timer.task && !open.some((o) => o.task.id === timer.task) && <option value={timer.task}>{nameOf(timer.task)}</option>}
            {open.map((o) => <option key={o.task.id} value={o.task.id}>{o.task.title}</option>)}
          </select>
        </label>
        <div className="focus-go">
          <button className="btn solid big" onClick={toggleTimer}>
            {running ? <Pause size={17} /> : <Play size={17} />}
            {running ? 'Pause' : started ? 'Resume' : timer.mode === 'focus' ? 'Start building' : 'Start break'}
          </button>
          <button className="btn big" aria-label="Reset timer" disabled={!started} onClick={() => resetTimer(timer.mode, timer.minutes)}><RotateCcw size={17} /></button>
        </div>
        <dl className="facts">
          <div><dt>Today</dt><dd>{fmtDur(todays.reduce((n, s) => n + s.min, 0))}</dd></div>
          <div><dt>Sessions</dt><dd>{todays.length}</dd></div>
          <div><dt>Day streak</dt><dd>{streak(sessions.map((s) => toKey(new Date(s.at))), now)}</dd></div>
        </dl>
        <div className="skyline" role="img" aria-label={`Focus over the last week: ${week.map((w) => `${fmt(w.d, { weekday: 'long' })} ${w.min} minutes`).join(', ')}`}>
          {week.map((w) => (
            <div key={w.d} data-today={w.d === now || undefined}>
              <span className="mono">{w.min || ''}</span>
              <i style={{ height: `${(w.min / most) * 100}%` }} />
              <span className="mono">{fmt(w.d, { weekday: 'narrow' })}</span>
            </div>
          ))}
        </div>
        {recent.length > 0 && (
          <ul className="log">
            {recent.map((s) => {
              const d = new Date(s.at)
              return (
                <li key={s.id}>
                  <b>{s.min} min</b><span>{nameOf(s.task)}</span>
                  <span className="mono">{toKey(d) === now ? fmtTime(d.getHours() * 60 + d.getMinutes(), settings.h24) : fmt(toKey(d), { weekday: 'short', day: 'numeric' })}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>
    </div>
  )
}
