import { useCallback, useMemo, useState } from 'react'
import { ChevronLeft, ChevronRight, Flame, Layers, Sprout, Timer } from 'lucide-react'
import { bestHour, focusHours, habitHue, have, measure, MILESTONES } from '../lib/build'
import { addDays, addMonths, fmt, fmtDur, fmtTime, sameMonth, today, toKey, weekKeys, type Key } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { streak } from '../lib/tasks'
import { WeekSheet, type WeekProps } from '../drawing/week'
import { Drawing } from './Drawing'
import { MilestoneArt } from './Milestone'
import { MonthModel } from './MonthModel'
import { useBuilt } from './useBuilt'

const more = (now: number, before: number, say = (n: number) => String(n)) => (now === before ? 'Same as last week' : `${say(Math.abs(now - before))} ${now > before ? 'more' : 'less'} than last week`)

export function ProgressView() {
  const { sessions, habits, settings } = useStore()
  const go = useUI((s) => s.go)
  const { built, run, sum } = useBuilt()
  const now = today()
  const [week, setWeek] = useState(now)
  const [month, setMonth] = useState(now)
  const days = weekKeys(week, settings.weekStart)
  const count = (keys: Key[]) => keys.reduce((n, d) => n + (built.get(d)?.length ?? 0), 0)
  const focus = (keys: Key[]) => sessions.filter((s) => keys.includes(toKey(new Date(s.at)))).reduce((n, s) => n + s.min, 0)
  const [mine, last] = [weekKeys(now, settings.weekStart), weekKeys(addDays(now, -7), settings.weekStart)]
  const upTo = last.filter((_, i) => mine[i] <= now) // compare the same days, or Monday always looks bad
  const past = mine.filter((d) => d <= now)
  const kept = habits.reduce((n, h) => n + past.filter((d) => h.days.includes(d)).length, 0)

  const props = useMemo<WeekProps>(() => ({
    goal: settings.goal, days: weekKeys(week, settings.weekStart).map((key) => ({ key, name: fmt(key, { weekday: 'short' }), hues: (built.get(key) ?? []).map((f) => f.hue), now: key === now, ahead: key > now })),
  }), [built, week, settings.goal, settings.weekStart, now])
  const day = useCallback((k: Key) => {
    const f = built.get(k) ?? []
    return { storeys: f.map((x) => ({ hue: x.hue, h: 0.19, done: true })), note: `${fmt(k, { day: 'numeric', month: 'short' })}: ${f.length ? `${f.length} finished` : 'nothing finished'}` }
  }, [built])

  return (
    <div className="page progress-page">
      <header className="page-head"><h1>Progress</h1><p className="quiet">Every floor is something you finished: a task, a habit, or 25 minutes of focus.</p></header>
      <div className="stats">
        <Stat icon={Flame} name="Streak" value={`${run.now} ${run.now === 1 ? 'day' : 'days'}`} note={run.holding && !run.today ? 'One thing today keeps it going' : run.now && run.now === run.best ? 'Your best so far' : `Best: ${run.best} days`} hot />
        <Stat icon={Layers} name="Finished this week" value={String(count(mine))} note={more(count(past), count(upTo))} />
        <Stat icon={Timer} name="Focus this week" value={fmtDur(focus(mine))} note={more(focus(past), focus(upTo), fmtDur)} />
        <Stat icon={Sprout} name="Habits this week" value={habits.length ? `${kept} of ${habits.length * past.length}` : 'None yet'} note={habits.length ? `${habits.length} ${habits.length === 1 ? 'habit' : 'habits'} so far` : 'Add one on Today'} />
      </div>

      <section className="card">
        <header className="card-head"><h2>{days.includes(now) ? 'This week' : `${fmt(days[0], { day: 'numeric', month: 'short' })} to ${fmt(days[6], { day: 'numeric', month: 'short' })}`}</h2>
          <Turn what="week" back={() => setWeek(addDays(week, -7))} on={days.includes(now) ? undefined : () => setWeek(addDays(week, 7))} /></header>
        <Drawing of={WeekSheet} props={props} className="week-drawing" label={`Finished each day, goal ${settings.goal}. ${props.days.filter((d) => !d.ahead).map((d) => `${d.name} ${d.hues.length}`).join(', ')}`} />
      </section>

      <div className="halves">
        <section className="card">
          <header className="card-head"><h2>{fmt(month, { month: 'long', ...(month.slice(0, 4) !== now.slice(0, 4) && { year: 'numeric' }) })}</h2>
            <Turn what="month" back={() => setMonth(addMonths(month, -1))} on={sameMonth(month, now) ? undefined : () => setMonth(addMonths(month, 1))} /></header>
          <MonthModel month={month} day={day} onPick={(k) => go('day', k)} label={`Everything finished in ${fmt(month, { month: 'long' })}, one tower for each day`} />
        </section>
        <div className="side">
        <section className="card">
          <h2>Habits</h2>
          {habits.length === 0 && <p className="quiet">Add a habit on Today and it grows here.</p>}
          <ul className="walls">
            {habits.map((h, i) => {
              const back = Array.from({ length: 35 }, (_, n) => addDays(now, n - 34))
              const n = back.filter((d) => h.days.includes(d)).length
              const k = streak(h.days, now)
              return (
                <li key={h.id} className={`c-${habitHue(h, i)}`}>
                  <p><b>{h.name}</b><span>{k > 1 ? `${k} days in a row` : `${n} in 5 weeks`}</span></p>
                  <div className="wall" role="img" aria-label={`Kept on ${n} of the last 35 days`}>{back.map((d) => <i key={d} title={`${fmt(d, { weekday: 'short', day: 'numeric', month: 'short' })}${h.days.includes(d) ? ', done' : ''}`} data-on={h.days.includes(d) || undefined} />)}</div>
                </li>
              )
            })}
          </ul>
        </section>
        <Hours />
        </div>
      </div>

      <section className="card">
        <h2>Milestones</h2>
        <ul className="milestones">
          {MILESTONES.map((m) => {
            const got = have(m, sum)
            const done = got >= m.need
            return (
              <li key={m.id} data-done={done || undefined}>
                <MilestoneArt id={m.id} done={done} />
                <b>{m.name}</b><small>{measure(m)}</small>
                {!done && <span className="meter" role="img" aria-label={`${got} of ${m.need}`}><i style={{ width: `${(got / m.need) * 100}%` }} /></span>}
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )
}

/** When focus happens, over the last 30 days. */
function Hours() {
  const sessions = useStore((s) => s.sessions)
  const h24 = useStore((s) => s.settings.h24)
  const since = Date.now() - 30 * 864e5
  const all = focusHours(sessions, since)
  const best = bestHour(sessions, since)
  const used = all.flatMap((m, h) => (m ? [h] : []))
  const [from, to] = [Math.min(7, ...used), Math.max(20, ...used)]
  const top = Math.max(1, ...all)
  const at = (h: number) => fmtTime(h * 60, h24)
  return (
    <section className="card">
      <h2>Best hours</h2>
      <p className="quiet">{best === null ? 'After two hours of focus, this shows when you do it best.' : `You focus most from ${at(best)} to ${at(best + 1)}. Keep it free for what matters.`}</p>
      <div className="hours" role="img" aria-label={`Focus by hour. ${used.map((h) => `${at(h)}: ${fmtDur(all[h])}`).join(', ') || 'Nothing yet'}`} style={{ gridTemplateColumns: `repeat(${to - from + 1}, minmax(0, 1fr))` }}>
        {all.slice(from, to + 1).map((m, i) => <span key={i} title={`${at(from + i)} to ${at(from + i + 1)}: ${m ? fmtDur(m) : 'none'}`} data-best={from + i === best || undefined}><i style={{ height: `${(m / top) * 100}%` }} />{(from + i) % 3 === 0 && <small>{from + i}</small>}</span>)}
      </div>
    </section>
  )
}

function Stat({ icon: Icon, name, value, note, hot }: { icon: typeof Flame; name: string; value: string; note: string; hot?: boolean }) {
  return <section className="card stat" data-hot={hot || undefined}><p><Icon size={17} aria-hidden />{name}</p><b>{value}</b><small>{note}</small></section>
}
function Turn({ what, back, on }: { what: string; back: () => void; on?: () => void }) {
  return (
    <div className="period">
      <button className="round" aria-label={`Previous ${what}`} onClick={back}><ChevronLeft size={18} /></button>
      <button className="round" aria-label={`Next ${what}`} disabled={!on} onClick={on}><ChevronRight size={18} /></button>
    </div>
  )
}
