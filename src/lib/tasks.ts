import { addDays, daysInMonth, fromKey, weekday, type Key } from './date'
import type { Occ, Task } from './types'

export const uid = () => Math.random().toString(36).slice(2, 10)

export const blankTask = (p: Partial<Task> = {}): Task => ({
  id: uid(), title: '', notes: '', date: null, time: null, dur: 60, project: null, flag: false,
  repeat: 'none', steps: [], done: false, doneOn: [], skip: [], doneAt: null, ...p,
})

export function occursOn(t: Task, d: Key) {
  if (!t.date) return false
  if (t.repeat === 'none') return t.date === d
  if (d < t.date || t.skip.includes(d)) return false
  const wd = weekday(d)
  switch (t.repeat) {
    case 'daily': return true
    case 'weekdays': return wd > 0 && wd < 6
    case 'weekly': return wd === weekday(t.date)
    case 'monthly': return fromKey(d).getDate() === Math.min(fromKey(t.date).getDate(), daysInMonth(d))
  }
}

export const isDone = (t: Task, d: Key) => (t.repeat === 'none' ? t.done : t.doneOn.includes(d))

/** Everything on a day: by start time, untimed last. */
export const occOn = (tasks: Task[], d: Key): Occ[] =>
  tasks
    .filter((t) => occursOn(t, d))
    .map((task) => ({ task, date: d, done: isDone(task, d) }))
    .sort((a, b) => (a.task.time ?? 1441) - (b.task.time ?? 1441))

export const overdue = (tasks: Task[], todayKey: Key) =>
  tasks.filter((t) => t.repeat === 'none' && !t.done && t.date !== null && t.date < todayKey)

export const load = (occ: Occ[]) => occ.reduce((s, o) => s + o.task.dur, 0)

/** Consecutive days up to today; an unticked today does not break the run. */
export function streak(days: Key[], todayKey: Key) {
  const set = new Set(days)
  let d = set.has(todayKey) ? todayKey : addDays(todayKey, -1)
  let n = 0
  while (set.has(d)) { n++; d = addDays(d, -1) }
  return n
}

/** Side-by-side lanes for blocks that overlap in time. */
export function lanes(occ: Occ[]) {
  const out = new Map<Occ, { lane: number; of: number }>()
  const timed = occ.filter((o) => o.task.time !== null)
    .sort((a, b) => a.task.time! - b.task.time! || b.task.dur - a.task.dur)
  let group: Occ[] = []
  let ends: number[] = []
  const flush = () => {
    group.forEach((o) => { out.get(o)!.of = ends.length })
    group = []; ends = []
  }
  for (const o of timed) {
    const s = o.task.time!
    if (group.length && s >= Math.max(...ends)) flush()
    let lane = ends.findIndex((e) => e <= s)
    if (lane < 0) lane = ends.length
    ends[lane] = s + Math.max(o.task.dur, 20)
    out.set(o, { lane, of: 1 })
    group.push(o)
  }
  flush()
  return out
}
