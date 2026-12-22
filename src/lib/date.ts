export type Key = string // YYYY-MM-DD

const pad = (n: number) => String(n).padStart(2, '0')
export const toKey = (d: Date): Key => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
/** Noon avoids every daylight-saving edge when adding days. */
export const fromKey = (k: Key) => {
  const [y, m, d] = k.split('-').map(Number)
  return new Date(y, m - 1, d, 12)
}
export const isKey = (s: string | undefined): s is Key =>
  !!s && /^\d{4}-\d{2}-\d{2}$/.test(s) && toKey(fromKey(s)) === s
export const today = () => toKey(new Date())
export const addDays = (k: Key, n: number) => {
  const d = fromKey(k)
  d.setDate(d.getDate() + n)
  return toKey(d)
}
export const addMonths = (k: Key, n: number) => {
  const d = fromKey(k)
  const day = d.getDate()
  d.setDate(1)
  d.setMonth(d.getMonth() + n)
  d.setDate(Math.min(day, daysInMonth(toKey(d))))
  return toKey(d)
}
export const daysInMonth = (k: Key) => {
  const d = fromKey(k)
  return new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
}
export const diffDays = (a: Key, b: Key) => Math.round((fromKey(b).getTime() - fromKey(a).getTime()) / 864e5)
export const weekday = (k: Key) => fromKey(k).getDay()
export const startOfWeek = (k: Key, weekStart: number) => addDays(k, -((weekday(k) - weekStart + 7) % 7))
export const weekKeys = (k: Key, weekStart: number) => {
  const s = startOfWeek(k, weekStart)
  return Array.from({ length: 7 }, (_, i) => addDays(s, i))
}
/** Only as many week rows as the month needs. */
export const monthKeys = (k: Key, weekStart: number) => {
  const first = k.slice(0, 8) + '01'
  const start = startOfWeek(first, weekStart)
  const rows = Math.ceil((diffDays(start, first) + daysInMonth(k)) / 7)
  return Array.from({ length: rows * 7 }, (_, i) => addDays(start, i))
}
export const sameMonth = (a: Key, b: Key) => a.slice(0, 7) === b.slice(0, 7)

export const fmt = (k: Key, o: Intl.DateTimeFormatOptions) => fromKey(k).toLocaleDateString('en-GB', o)
export const fmtShort = (k: Key) => fmt(k, { weekday: 'short', day: 'numeric', month: 'short' }).replace(',', '')
export const fmtRelative = (k: Key) => {
  const n = diffDays(today(), k)
  return n === 0 ? 'Today' : n === 1 ? 'Tomorrow' : n === -1 ? 'Yesterday' : fmtShort(k)
}
/** For use mid-sentence: "Moved to tomorrow". */
export const fmtInline = (k: Key) => (Math.abs(diffDays(today(), k)) < 2 ? fmtRelative(k).toLowerCase() : fmtRelative(k))
export const fmtTime = (min: number, h24 = true) => {
  const h = Math.floor(min / 60) % 24
  const m = min % 60
  if (h24) return `${pad(h)}:${pad(m)}`
  return `${h % 12 || 12}${m ? ':' + pad(m) : ''}${h < 12 ? 'am' : 'pm'}`
}
export const fmtDur = (min: number) => {
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}
export const nowMinutes = () => {
  const d = new Date()
  return d.getHours() * 60 + d.getMinutes()
}
