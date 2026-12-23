import { fmtDur, today, toKey } from '../lib/date'
import { calm } from '../lib/iso'
import { useStore } from '../lib/store'
import { occOn } from '../lib/tasks'
import { FocusScene } from './FocusScene'
import { Seg } from './bits'
import { clock, leftMs, resetTimer, setTimer, toggleTimer, useTick } from './useTimer'

export function FocusView() {
  const { timer, sessions, tasks } = useStore()
  useTick(calm() ? 1000 : 60)
  const left = leftMs(timer)
  const running = timer.endsAt !== null
  const started = running || left < timer.minutes * 6e4
  const now = today()
  const mins = sessions.filter((s) => toKey(new Date(s.at)) === now).reduce((n, s) => n + s.min, 0)
  const open = occOn(tasks, now).filter((o) => !o.done)
  const focus = timer.mode === 'focus'
  const picked = tasks.find((t) => t.id === timer.task)

  return (
    <div className="page focus">
      <h1 className="sr">Focus</h1>
      <Seg label="Timer" value={timer.mode} options={[['focus', 'Focus'], ['break', 'Break']]} onChange={(m) => resetTimer(m, m === 'focus' ? 25 : 5)} />
      <FocusScene minutes={timer.minutes} built={timer.minutes - left / 6e4} running={running} />
      <p className="clock" role="timer" aria-live="off">{clock(left)}</p>
      {started ? (
        <p className="on-task">{focus ? picked?.title ?? 'Focus' : 'Take a break'}</p>
      ) : (
        <>
          <div className="lengths" role="group" aria-label="Length">
            {(focus ? [15, 25, 45, 60] : [5, 10, 15]).map((m) => <button key={m} aria-pressed={timer.minutes === m} onClick={() => resetTimer(timer.mode, m)}>{m} min</button>)}
          </div>
          {focus && open.length > 0 && (
            <select className="quiet-select" aria-label="Working on" value={timer.task ?? ''} onChange={(e) => setTimer({ task: e.target.value || null })}>
              <option value="">Choose a task (optional)</option>
              {open.map((o) => <option key={o.task.id} value={o.task.id}>{o.task.title}</option>)}
            </select>
          )}
        </>
      )}
      <div className="focus-go">
        <button className="btn main big" onClick={toggleTimer}>{running ? 'Pause' : started ? 'Resume' : 'Start'}</button>
        {started && <button className="btn big" onClick={() => resetTimer(timer.mode, timer.minutes)}>End</button>}
      </div>
      {mins > 0 && <p className="quiet">{fmtDur(mins)} today</p>}
    </div>
  )
}
