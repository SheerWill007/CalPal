import { addDays, toKey, type Key } from './date'
import type { Data } from './store'
import { occOn } from './tasks'
import { HATCHES, type Habit, type Hatch, type Occ, type Task } from './types'

/**
 * Everything finished is a floor: one for each task, one for each habit ticked, and one for every
 * 25 minutes of focus. A day's floors make its building.
 */
export interface Floor { id: string; hue: Hatch | 'none'; kind: 'task' | 'habit' | 'focus' }
export type Built = Map<Key, Floor[]>
type Source = Pick<Data, 'tasks' | 'projects' | 'habits' | 'sessions'>

export const focusFloors = (min: number) => (min < 10 ? 0 : Math.max(1, Math.round(min / 25)))
export const habitHue = (h: Habit, i: number): Hatch => h.hatch ?? HATCHES[(i * 3 + 3) % HATCHES.length]

export function buildings({ tasks, projects, habits, sessions }: Source, dayOf = (ms: number): Key => toKey(new Date(ms))): Built {
  const out: Built = new Map()
  const add = (d: Key | null, f: Floor) => { if (!d) return; const l = out.get(d); if (l) l.push(f); else out.set(d, [f]) }
  const hue = new Map(projects.map((p) => [p.id, p.hatch]))
  const of = (id: string | null) => (id && hue.get(id)) || 'none'
  for (const t of tasks) {
    if (t.repeat === 'none') { if (t.done) add(t.doneAt ?? t.date, { id: t.id, hue: of(t.project), kind: 'task' }) }
    else for (const d of t.doneOn) add(d, { id: `${t.id}/${d}`, hue: of(t.project), kind: 'task' })
  }
  habits.forEach((h, i) => { for (const d of h.days) add(d, { id: `${h.id}/${d}`, hue: habitHue(h, i), kind: 'habit' }) })
  const project = new Map(tasks.map((t) => [t.id, t.project]))
  for (const s of sessions) {
    const own = s.task ? of(project.get(s.task) ?? null) : 'none'
    for (let k = 0; k < focusFloors(s.min); k++) add(dayOf(s.at), { id: `${s.id}/${k}`, hue: own === 'none' ? 'horiz' : own, kind: 'focus' })
  }
  return out
}

export interface Streak {
  now: number
  best: number
  /** yesterday was missed, so today decides */
  holding: boolean
  today: boolean
  /** missed days the streak carried on through */
  rests: Set<Key>
}
/** One missed day is a rest. Two in a row start the count again. */
export function streakOf(built: Built, today: Key): Streak {
  const days = [...built.keys()].filter((d) => d <= today).sort()
  const rests = new Set<Key>()
  if (!days.length) return { now: 0, best: 0, holding: false, today: false, rests }
  let [run, best, gap] = [0, 0, 0]
  for (let d = days[0]; d <= today; d = addDays(d, 1)) {
    if (built.has(d)) {
      if (gap === 1) rests.add(addDays(d, -1))
      run++
      gap = 0
      best = Math.max(best, run)
    } else if (d < today && ++gap === 2) run = 0
  }
  return { now: run, best, holding: gap === 1 && run > 0, today: built.has(today), rests }
}

export interface Totals { floors: number; focus: number; best: number }
export const totals = (built: Built, sessions: Data['sessions'], best: number): Totals => ({
  floors: [...built.values()].reduce((n, l) => n + l.length, 0), focus: sessions.reduce((n, s) => n + s.min, 0), best,
})

export type Measure = 'floors' | 'days' | 'hours'
export interface Milestone { id: string; name: string; need: number; of: Measure }
/** Small ones first, so there is always something within reach. */
export const MILESTONES: Milestone[] = [
  { id: 'f10', name: 'Groundwork', need: 10, of: 'floors' }, { id: 'd3', name: 'Three in a row', need: 3, of: 'days' }, { id: 'h5', name: 'Deep foundations', need: 5, of: 'hours' },
  { id: 'd7', name: 'Full week', need: 7, of: 'days' }, { id: 'f50', name: 'Mid-rise', need: 50, of: 'floors' }, { id: 'h20', name: 'Steady hands', need: 20, of: 'hours' },
  { id: 'd21', name: 'Habit formed', need: 21, of: 'days' }, { id: 'f150', name: 'High-rise', need: 150, of: 'floors' }, { id: 'h50', name: 'Master builder', need: 50, of: 'hours' },
  { id: 'd60', name: 'Unshakeable', need: 60, of: 'days' }, { id: 'f500', name: 'Skyline', need: 500, of: 'floors' }, { id: 'd100', name: 'Landmark', need: 100, of: 'days' },
]
export const have = (m: Milestone, t: Totals) => (m.of === 'floors' ? t.floors : m.of === 'days' ? t.best : Math.floor(t.focus / 60))
export const measure = (m: Milestone) => (m.of === 'floors' ? `${m.need} floors` : m.of === 'days' ? `${m.need} days in a row` : `${m.need} hours of focus`)
export const earned = (t: Totals) => MILESTONES.filter((m) => have(m, t) >= m.need).map((m) => m.id)

/** Minutes of focus in each hour of the day, split where a session crosses the hour. */
export function focusHours(sessions: Data['sessions'], since = 0) {
  const out = Array<number>(24).fill(0)
  for (const s of sessions) if (s.at >= since) for (let left = s.min, end = s.at; left > 0;) {
    const d = new Date(end - 1)
    const part = Math.min(left, d.getMinutes() + 1)
    out[d.getHours()] += part
    left -= part
    end -= part * 6e4
  }
  return out
}
/** The hour someone focuses best, once there is enough to tell. */
export function bestHour(sessions: Data['sessions'], since = 0) {
  const h = focusHours(sessions, since)
  return h.reduce((n, m) => n + m, 0) < 120 ? null : h.indexOf(Math.max(...h))
}

/** The same id a task's floor will have once it is finished. */
export const floorId = (o: Occ) => (o.task.repeat === 'none' ? o.task.id : `${o.task.id}/${o.date}`)

/** The one task to do now: whatever is on, then the important ones, then the next by the clock. */
export function nextUp(tasks: Task[], day: Key, now: number): Occ | null {
  const open = occOn(tasks, day).filter((o) => !o.done)
  const on = open.find((o) => o.task.time !== null && o.task.time <= now + 10 && o.task.time + o.task.dur > now)
  return on ?? open.find((o) => o.task.flag) ?? open.find((o) => o.task.time !== null && o.task.time > now) ?? open[0] ?? null
}

/** What would help most at this moment. */
export function advice(o: { open: number; done: number; late: number; planned: boolean; wrapped: boolean; hour: number }): 'plan' | 'focus' | 'wrap' | 'rest' {
  if (o.wrapped) return 'rest'
  if (o.open + o.done === 0) return o.hour >= 20 ? 'rest' : 'plan'
  if (o.open === 0 || o.hour >= 19) return 'wrap'
  if (!o.planned && o.hour < 12 && (o.late > 0 || o.open < 3)) return 'plan'
  return 'focus'
}
