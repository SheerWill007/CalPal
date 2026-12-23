import { addDays, type Key } from './date'
import { isDone, occursOn } from './tasks'
import { dayIn, toUtc } from './tz'
import type { Prefs, Task } from './types'

export interface Due { at: number; key: string; kind: 'task' | 'digest' | 'nudge'; date: Key; task?: Task }
type Want = { push: boolean }

const live = (t: Task) => t.date !== null && t.time !== null

/** Everything that should be sent after `from`, up to and including `to`. */
export function dueBetween(tasks: Task[], p: Prefs, want: Want, from: number, to: number): Due[] {
  const out: Due[] = []
  const last = addDays(dayIn(to + p.lead * 6e4, p.tz), 0)
  for (let d = dayIn(from, p.tz); d <= last; d = addDays(d, 1)) {
    if (p.digest) out.push({ at: toUtc(d, p.digestAt, p.tz), key: `digest/${d}`, kind: 'digest', date: d })
    if (want.push && p.nudge) out.push({ at: toUtc(d, p.nudgeAt, p.tz), key: `nudge/${d}`, kind: 'nudge', date: d })
    if (want.push) for (const t of tasks)
      if (live(t) && occursOn(t, d) && !isDone(t, d)) {
        const at = toUtc(d, t.time!, p.tz) - p.lead * 6e4
        // The time is part of the key, so moving a task to later reminds again.
        out.push({ at, key: `${t.id}/${d}/${t.time}`, kind: 'task', date: d, task: t })
      }
  }
  return out.filter((x) => x.at > from && x.at <= to).sort((a, b) => a.at - b.at)
}

/** When to look at this person next. Null if nothing is coming within six weeks. */
export function nextDue(tasks: Task[], p: Prefs, want: Want, after: number): number | null {
  let best = Infinity
  const start = dayIn(after, p.tz)
  for (const time of [p.digest && p.digestAt, want.push && p.nudge && p.nudgeAt]) {
    if (time === false) continue
    for (let i = 0; i < 3; i++) {
      const at = toUtc(addDays(start, i), time, p.tz)
      if (at > after) { best = Math.min(best, at); break }
    }
  }
  if (want.push) for (const t of tasks) {
    if (!live(t)) continue
    const days = t.repeat === 'none' ? [t.date!] : Array.from({ length: 42 }, (_, i) => addDays(start, i))
    for (const d of days) {
      if (!occursOn(t, d) || isDone(t, d)) continue
      const at = toUtc(d, t.time!, p.tz) - p.lead * 6e4
      if (at > after) { best = Math.min(best, at); break }
    }
  }
  return best === Infinity ? null : best
}
