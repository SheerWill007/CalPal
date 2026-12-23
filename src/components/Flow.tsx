import { useState } from 'react'
import { ArrowRight, Plus, Star, X } from 'lucide-react'
import { bestHour, nextUp } from '../lib/build'
import { addDays, fmt, fmtDur, fmtInline, fmtRelative, fmtTime, nowMinutes, today, type Key } from '../lib/date'
import { applyBlueprint } from '../lib/quick'
import { useStore, useUI } from '../lib/store'
import { load, occOn, overdue } from '../lib/tasks'
import type { Occ, Task } from '../lib/types'
import { AddLine, CloseButton, Dialog, Dot } from './bits'
import { Site } from './Hero'
import { useBuilt } from './useBuilt'
import { focusOn } from './useTimer'

const close = () => useUI.setState({ flow: null })
type Where = 'day' | 'next' | 'week' | 'none' | 'stay'

export function Flow() {
  const flow = useUI((s) => s.flow)!
  return flow.kind === 'plan' ? <Plan day={flow.day} /> : <Wrap day={flow.day} />
}

/** Sends tasks where they were told to go, in one change that can be undone. */
function send(tasks: Task[], where: Record<string, Where>, day: Key, usual: Where) {
  const to = (w: Where) => (w === 'day' ? day : w === 'next' ? addDays(day, 1) : w === 'week' ? addDays(day, 7) : null)
  const before = new Map<string, Task>()
  for (const t of tasks) if ((where[t.id] ?? usual) !== 'stay') before.set(t.id, t)
  if (!before.size) return
  useStore.setState((s) => ({ tasks: s.tasks.map((t) => (before.has(t.id) ? { ...t, date: to(where[t.id] ?? usual), ...((where[t.id] ?? usual) === 'none' && { time: null }) } : t)) }))
  useUI.getState().toast(`${before.size} ${before.size === 1 ? 'task' : 'tasks'} moved`, () => useStore.setState((s) => ({ tasks: s.tasks.map((t) => before.get(t.id) ?? t) })))
}

const Sort = ({ task, value, options, onChange }: { task: Task; value: Where; options: [Where, string][]; onChange: (w: Where) => void }) => (
  <li><Dot id={task.project} /><span>{task.title}{task.date && task.date !== today() && <small>{fmtRelative(task.date)}</small>}</span>
    <select aria-label={`Move ${task.title}`} value={value} onChange={(e) => onChange(e.target.value as Where)}>{options.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></li>
)

/** Three short steps: what is left over, what is on, and what matters most. */
function Plan({ day }: { day: Key }) {
  const { tasks, blueprints, sessions, settings, saveTask, patchOcc, setSettings } = useStore()
  const here = day === today()
  const [late] = useState(() => (here ? overdue(tasks, day) : []))
  const [at, setAt] = useState(late.length ? 0 : 1)
  const [where, setWhere] = useState<Record<string, Where>>({})
  const occ = occOn(tasks, day)
  const open = occ.filter((o) => !o.done)
  const someday = tasks.filter((t) => !t.date && !t.done).slice(0, 6)
  const stars = open.filter((o) => o.task.flag).length
  const name = here ? 'today' : fmtInline(day)
  const next = here ? nextUp(tasks, day, nowMinutes()) : null
  const finish = (go: boolean) => { if (here) setSettings({ planned: day }); close(); if (go && next) focusOn(next.task.id) }
  const time = load(open)
  const best = bestHour(sessions, Date.now() - 30 * 864e5)

  return (
    <Dialog className="sheet flow" label="Plan the day" onClose={close}>
      <div className="sheet-in">
        <header><ol className="steps-bar" aria-label={`Step ${at + 1} of 3`}>{[0, 1, 2].map((i) => <li key={i} data-on={i <= at || undefined} />)}</ol><CloseButton onClick={close} /></header>
        <div className="sheet-body" key={at}>
          {at === 0 && (
            <>
              <h2>Left over from earlier</h2><p className="quiet">Bring along what still matters. Let go of the rest.</p>
              <ul className="list sort">{late.map((t) => <Sort key={t.id} task={t} value={where[t.id] ?? 'day'} onChange={(w) => setWhere({ ...where, [t.id]: w })} options={[['day', 'Today'], ['next', 'Tomorrow'], ['week', 'In a week'], ['none', 'No date']]} />)}</ul>
            </>
          )}
          {at === 1 && (
            <>
              <h2>What’s on {name}?</h2><p className="quiet">Write it down and it’s off your mind. “3pm”, “45m” and “#work” are understood.</p>
              <ul className="list sort">
                {occ.map((o) => (
                  <li key={o.task.id}><Dot id={o.task.project} /><span>{o.task.title}{o.task.time !== null && <small>{fmtTime(o.task.time, settings.h24)}</small>}</span>
                    {!o.done && <button className="round" aria-label={`Take ${o.task.title} off ${name}`} onClick={() => patchOcc(o, { date: null, time: null })}><X size={15} /></button>}</li>
                ))}
                <li><AddLine day={day} /></li>
              </ul>
              {blueprints.length > 0 && <><h3>Add a template</h3><div className="chips-row">{blueprints.map((b) => <button key={b.id} className={`tint c-${b.hatch}`} onClick={() => applyBlueprint(b, day)}>{b.name}</button>)}</div></>}
              {someday.length > 0 && <><h3>Without a date</h3><div className="chips-row">{someday.map((t) => <button key={t.id} className="tint" onClick={() => saveTask({ ...t, date: day })}><Plus size={14} aria-hidden />{t.title}</button>)}</div></>}
            </>
          )}
          {at === 2 && (
            <>
              <h2>What matters most?</h2><p className="quiet">Pick up to three. They come first.</p>
              {open.length ? <ul className="list sort">{open.map((o) => <Pick key={o.task.id} occ={o} full={stars >= 3} />)}</ul> : <p className="quiet">Nothing is planned yet. Go back and add a task.</p>}
              {open.length > 0 && <p className="note" data-full={time > 420 || undefined}>{open.length} {open.length === 1 ? 'task' : 'tasks'}, {fmtDur(time)}.{time > 420 ? ' That’s a lot for one day. Could something wait?' : best !== null ? ` You focus best around ${fmtTime(best * 60, settings.h24)}.` : ' That leaves room to breathe.'}</p>}
            </>
          )}
        </div>
        <footer>
          {at > (late.length ? 0 : 1) && <button className="btn" onClick={() => setAt(at - 1)}>Back</button>}
          {at < 2 ? <button className="btn main" onClick={() => { if (at === 0) send(late, where, day, 'day'); setAt(at + 1) }}>Next<ArrowRight size={16} aria-hidden /></button>
            : <>{next && <button className="btn" onClick={() => finish(true)}>Start with the first</button>}<button className="btn main" onClick={() => finish(false)}>Done</button></>}
        </footer>
      </div>
    </Dialog>
  )
}
function Pick({ occ, full }: { occ: Occ; full: boolean }) {
  const { task } = occ
  return (
    <li><button className="pick" role="checkbox" aria-checked={task.flag} disabled={full && !task.flag} onClick={() => useStore.getState().saveTask({ ...task, flag: !task.flag })}>
      <Dot id={task.project} /><span>{task.title}</span><Star size={18} aria-hidden /></button></li>
  )
}

/** Look at what was built, move the rest on, and close the day. */
function Wrap({ day }: { day: Key }) {
  const { tasks, notes, set, setSettings } = useStore()
  const { built } = useBuilt()
  const [good, setGood] = useState('')
  const [where, setWhere] = useState<Record<string, Where>>({})
  const occ = occOn(tasks, day)
  const rest = occ.filter((o) => !o.done && o.task.repeat === 'none').map((o) => o.task)
  const [still] = useState<Occ[]>(() => occ.filter((o) => o.done))
  const n = built.get(day)?.length ?? 0
  const finish = () => {
    send(rest, where, day, 'next')
    if (good.trim()) set({ notes: { ...notes, [day]: [notes[day], `Good today: ${good.trim()}`].filter(Boolean).join('\n') } })
    setSettings({ wrapped: day })
    close()
    if (!rest.length) useUI.getState().toast('Day wrapped up. See you tomorrow.')
  }
  return (
    <Dialog className="sheet flow" label="Wrap up the day" onClose={close}>
      <form className="sheet-in" onSubmit={(e) => { e.preventDefault(); finish() }}>
        <header><h2>{fmt(day, { weekday: 'long' })}</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">
          <div className="wrap-site"><Site date={day} occ={still} /></div>
          <h2>{n ? `You finished ${n} ${n === 1 ? 'thing' : 'things'} today` : 'A quiet day. That’s fine.'}</h2>
          {rest.length > 0 && (
            <><h3>Still open</h3>
              <ul className="list sort">{rest.map((t) => <Sort key={t.id} task={t} value={where[t.id] ?? 'next'} onChange={(w) => setWhere({ ...where, [t.id]: w })} options={[['next', 'Tomorrow'], ['week', 'In a week'], ['none', 'No date'], ['stay', 'Leave it']]} />)}</ul></>
          )}
          <h3><label htmlFor="good">One good thing about today</label></h3>
          <input id="good" className="boxed" value={good} placeholder="Optional. It goes in the day’s notes." onChange={(e) => setGood(e.target.value)} />
        </div>
        <footer><button className="btn main">Finish the day</button></footer>
      </form>
    </Dialog>
  )
}
