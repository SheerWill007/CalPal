import { addDays, fromKey, weekday, type Key } from './date'
import { transitions, offsetAt } from './tz'
import type { Project, Task } from './types'

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\r?\n/g, '\\n').replace(/([,;])/g, '\\$1')
const compact = (k: Key) => k.replace(/-/g, '')
const p2 = (n: number) => String(n).padStart(2, '0')
const utc = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '')
const stamp = (k: Key, min: number) => `${compact(addDays(k, Math.floor(min / 1440)))}T${p2(Math.floor(min / 60) % 24)}${p2(min % 60)}00`

/** Lines may not pass 75 bytes; continuations start with a space. */
function fold(line: string) {
  const out: string[] = []
  let cur = ''
  let size = 0
  for (const ch of line) {
    const n = new TextEncoder().encode(ch).length
    if (size + n > (out.length ? 74 : 75)) { out.push(cur); cur = ''; size = 0 }
    cur += ch
    size += n
  }
  return [...out, cur].join('\r\n ')
}

/** Spells out the zone's clock changes, so every calendar app agrees on the times. */
function zone(tz: string, now: number) {
  const off = (ms: number) => { const m = Math.abs(ms) / 6e4; return `${ms < 0 ? '-' : '+'}${p2(Math.floor(m / 60))}${p2(m % 60)}` }
  const from = now - 400 * 864e5
  const base = offsetAt(from, tz)
  const part = (kind: string, at: string, a: number, b: number) =>
    [`BEGIN:${kind}`, `DTSTART:${at}`, `TZOFFSETFROM:${off(a)}`, `TZOFFSETTO:${off(b)}`, `END:${kind}`]
  return [
    'BEGIN:VTIMEZONE', `TZID:${tz}`,
    ...part('STANDARD', '19700101T000000', base, base),
    ...transitions(from, now + 1100 * 864e5, tz).flatMap((t) =>
      part(t.after > t.before ? 'DAYLIGHT' : 'STANDARD', utc(t.at + t.before).slice(0, 15), t.before, t.after)),
    'END:VTIMEZONE',
  ]
}

function rule(t: Task) {
  switch (t.repeat) {
    case 'daily': return 'FREQ=DAILY'
    case 'weekdays': return 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR'
    case 'weekly': return 'FREQ=WEEKLY'
    default: {
      const day = fromKey(t.date!).getDate()
      // Short months fall back to their last day, as they do in the app.
      return day <= 28 ? 'FREQ=MONTHLY' : `FREQ=MONTHLY;BYMONTHDAY=${Array.from({ length: day - 27 }, (_, i) => 28 + i)};BYSETPOS=-1`
    }
  }
}

export function toICS(tasks: Task[], projects: Project[], tz: string, now = Date.now()) {
  const events = tasks.filter((t) => t.date).flatMap((t) => {
    const allDay = t.time === null
    const at = (k: Key, min: number) => (allDay ? `;VALUE=DATE:${compact(k)}` : `;TZID=${tz}:${stamp(k, min)}`)
    let start = t.date!
    if (t.repeat === 'weekdays') while ([0, 6].includes(weekday(start))) start = addDays(start, 1)
    return [
      'BEGIN:VEVENT', `UID:${t.id}@calpal`, `DTSTAMP:${utc(now)}`,
      `DTSTART${at(start, t.time ?? 0)}`,
      `DTEND${allDay ? at(addDays(start, 1), 0) : at(start, t.time! + t.dur)}`,
      `SUMMARY:${t.repeat === 'none' && t.done ? '✓ ' : ''}${esc(t.title)}`,
      ...(t.notes ? [`DESCRIPTION:${esc(t.notes)}`] : []),
      ...(projects.some((p) => p.id === t.project) ? [`CATEGORIES:${esc(projects.find((p) => p.id === t.project)!.name)}`] : []),
      ...(t.repeat === 'none' ? [] : [`RRULE:${rule(t)}`, ...t.skip.map((k) => `EXDATE${at(k, t.time ?? 0)}`)]),
      ...(t.flag ? ['PRIORITY:1'] : []),
      'END:VEVENT',
    ]
  })
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//CalPal//EN', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:CalPal', `X-WR-TIMEZONE:${tz}`,
    'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H', ...zone(tz, now), ...events, 'END:VCALENDAR', '',
  ].map(fold).join('\r\n')
}
