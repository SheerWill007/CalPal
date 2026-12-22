import { addDays, addMonths, fromKey, isKey, toKey, weekday, type Key } from './date'
import type { Project, Repeat } from './types'

export interface Parsed {
  title: string
  date?: Key | null
  time?: number
  dur?: number
  project?: string
  flag?: boolean
  repeat?: Repeat
}

const WD: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 }
const WDRE = '(sun|mon|tue|wed|thu|fri|sat)(?:day|s|sday|nesday|rs|rsday|urday)?'
const MON = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONRE = '(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)(?:uary|ruary|ch|il|e|y|ust|t|tember|ober|ember)?'

/** "Review drawings fri 14:00 1h #studio !" -> title plus fields. Unrecognised words stay in the title. */
export function parseQuick(input: string, todayKey: Key, projects: Project[]): Parsed {
  let s = ` ${input} `
  const r: Parsed = { title: '' }
  const take = (src: string, fn: (m: RegExpExecArray) => boolean | void) => {
    const m = new RegExp(`(?<=\\s)${src}(?=[\\s,])`, 'i').exec(s)
    if (m && fn(m) !== false) s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)
  }
  const nextWd = (name: string) => {
    const n = (WD[name.toLowerCase()] - weekday(todayKey) + 7) % 7
    return addDays(todayKey, n || 7)
  }
  const clock = (h: string, m?: string, ap?: string) => {
    let hh = +h
    if (hh > (ap ? 12 : 23) || +(m ?? 0) > 59) return null
    if (ap) hh = (hh % 12) + (ap.toLowerCase() === 'pm' ? 12 : 0)
    return hh * 60 + +(m ?? 0)
  }

  // Repeats
  take(`every\\s+${WDRE}`, (m) => {
    r.repeat = 'weekly'
    r.date = WD[m[1].toLowerCase()] === weekday(todayKey) ? todayKey : nextWd(m[1])
  })
  take('(?:every\\s+(day|weekday|week|month)|(daily|weekdays|weekly|monthly))', (m) => {
    if (r.repeat) return false
    const w = (m[1] ?? m[2]).toLowerCase()
    r.repeat = w.startsWith('weekday') ? 'weekdays' : w.startsWith('week') ? 'weekly' : w.startsWith('month') ? 'monthly' : 'daily'
  })

  // Time ranges: 14:00-15:30, 2-3pm
  take('(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?\\s*(?:-|–|to)\\s*(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)?', (m) => {
    if (!m[2] && !m[3] && !m[5] && !m[6]) return false
    const end = clock(m[4], m[5], m[6])
    let start = clock(m[1], m[2], m[3] ?? m[6])
    if (start !== null && end !== null && start >= end && !m[3] && m[6]) start = clock(m[1], m[2], 'am')
    if (start === null || end === null || end <= start) return false
    r.time = start
    r.dur = end - start
  })
  if (r.time === undefined) take('(?:at\\s+|@)?(\\d{1,2})(?::(\\d{2}))?\\s*(am|pm)', (m) => {
    const t = clock(m[1], m[2], m[3]); if (t === null) return false; r.time = t
  })
  if (r.time === undefined) take('(?:at\\s+|@)?(\\d{1,2}):(\\d{2})', (m) => {
    const t = clock(m[1], m[2]); if (t === null) return false; r.time = t
  })
  if (r.time === undefined) take('(?:at\\s+)?(noon|midday)', () => { r.time = 720 })
  if (r.time === undefined) take('(?:at\\s+|@)(\\d{1,2})', (m) => {
    const h = +m[1]; if (h > 23) return false; r.time = (h >= 1 && h <= 7 ? h + 12 : h) * 60
  })

  // Length
  if (r.dur === undefined) take('(?:for\\s+)?(\\d+(?:\\.\\d+)?)\\s*h(?:rs?|ours?)?(?:\\s*(\\d{1,2})\\s*m(?:ins?)?|(\\d{2}))?', (m) => {
    r.dur = Math.round(+m[1] * 60) + +(m[2] ?? m[3] ?? 0)
  })
  if (r.dur === undefined) take('(?:for\\s+)?(\\d{1,3})\\s*m(?:ins?|inutes?)?', (m) => { r.dur = +m[1] })
  if (r.dur !== undefined) r.dur = Math.min(Math.max(r.dur, 5), 24 * 60 - (r.time ?? 0))

  // Dates
  const date = (src: string, fn: (m: RegExpExecArray) => Key | null | false) => {
    if (r.date !== undefined) return
    take(src, (m) => { const d = fn(m); if (d === false) return false; r.date = d })
  }
  const dayMonth = (d: string, mon: string, y?: string) => {
    const base = fromKey(todayKey)
    const mi = MON.indexOf(mon.toLowerCase())
    const make = (yr: number) => toKey(new Date(yr, mi, +d, 12))
    const k = make(y ? +y : base.getFullYear())
    if (fromKey(k).getMonth() !== mi) return false as const
    return !y && k < todayKey ? make(base.getFullYear() + 1) : k
  }
  date('(\\d{4}-\\d{2}-\\d{2})', (m) => (isKey(m[1]) ? m[1] : false))
  date(`(?:on\\s+)?(\\d{1,2})(?:st|nd|rd|th)?\\s+${MONRE}(?:\\s+(\\d{4}))?`, (m) => dayMonth(m[1], m[2], m[3]))
  date(`(?:on\\s+)?${MONRE}\\s+(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+(\\d{4}))?`, (m) => dayMonth(m[2], m[1], m[3]))
  date('(today|tonight)', () => todayKey)
  date('(tomorrow|tmrw?|tom)', () => addDays(todayKey, 1))
  date('in\\s+(\\d{1,3})\\s+(day|week|month)s?', (m) =>
    m[2].toLowerCase() === 'month' ? addMonths(todayKey, +m[1]) : addDays(todayKey, +m[1] * (m[2].toLowerCase() === 'week' ? 7 : 1)))
  date('next\\s+week', () => addDays(todayKey, 7))
  date('(someday|unscheduled)', () => null)
  date(`(?:on\\s+|next\\s+|this\\s+)?${WDRE}`, (m) => nextWd(m[1]))

  take('#([\\p{L}\\d_-]+)'.replace('\\p{L}', 'a-zà-ž'), (m) => {
    const q = m[1].toLowerCase()
    const flat = (p: Project) => p.name.toLowerCase().replace(/\s+/g, '')
    const p = projects.find((p) => flat(p) === q) ?? projects.find((p) => flat(p).startsWith(q))
    if (!p) return false
    r.project = p.id
  })
  take('!{1,3}', () => { r.flag = true })

  r.title = s.replace(/\s+/g, ' ').replace(/\s+,/g, ',').trim().replace(/^[,\s]+|[,\s]+$/g, '')
  return r
}
