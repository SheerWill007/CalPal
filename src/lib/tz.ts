import type { Key } from './date'

const cache = new Map<string, Intl.DateTimeFormat>()
const format = (tz: string) => {
  let f = cache.get(tz)
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric',
    })
    cache.set(tz, f)
  }
  return f
}
export const validTz = (tz: string) => { try { format(tz); return true } catch { return false } }
export const localTz = () => Intl.DateTimeFormat().resolvedOptions().timeZone

/** Milliseconds a zone is ahead of UTC at a given moment. */
export function offsetAt(ms: number, tz: string) {
  const p = Object.fromEntries(format(tz).formatToParts(ms).map((x) => [x.type, +x.value]))
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000
}

/** The moment a wall clock in `tz` shows this day and time. */
export function toUtc(day: Key, minutes: number, tz: string) {
  const [y, m, d] = day.split('-').map(Number)
  const wall = Date.UTC(y, m - 1, d, 0, minutes)
  // A second pass settles times close to a clock change.
  return wall - offsetAt(wall - offsetAt(wall, tz), tz)
}
export function dayIn(ms: number, tz: string): Key {
  return new Date(ms + offsetAt(ms, tz)).toISOString().slice(0, 10)
}

/** Clock changes between two moments, found by halving. */
export function transitions(from: number, to: number, tz: string) {
  const out: { at: number; before: number; after: number }[] = []
  const step = 7 * 864e5
  for (let a = from; a < to; a += step) {
    const before = offsetAt(a, tz)
    const after = offsetAt(a + step, tz)
    if (before === after) continue
    let [lo, hi] = [a, a + step]
    while (hi - lo > 1000) {
      const mid = Math.floor((lo + hi) / 2)
      if (offsetAt(mid, tz) === before) lo = mid
      else hi = mid
    }
    out.push({ at: Math.round(hi / 60000) * 60000, before, after })
  }
  return out
}
