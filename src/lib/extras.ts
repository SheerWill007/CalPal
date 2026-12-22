import { addDays, fromKey, type Key } from './date'
import type { Project, Task } from './types'

let ac: AudioContext | null = null
/** A short knock for ticks, two rising notes for a finished timer. */
export function play(kind: 'tick' | 'finish') {
  try {
    ac ??= new AudioContext()
    const notes = kind === 'tick' ? [[520, 0, 0.07]] : [[440, 0, 0.35], [660, 0.18, 0.6]]
    for (const [f, at, len] of notes) {
      const o = ac.createOscillator()
      const g = ac.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      const t = ac.currentTime + at
      g.gain.setValueAtTime(0.12, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      o.connect(g).connect(ac.destination)
      o.start(t)
      o.stop(t + len)
    }
  } catch { /* audio is a nicety */ }
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

const RULE = { daily: 'FREQ=DAILY', weekdays: 'FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR', weekly: 'FREQ=WEEKLY', monthly: 'FREQ=MONTHLY' }
export function toICS(tasks: Task[], projects: Project[]) {
  const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/([,;])/g, '\\$1')
  const compact = (k: Key) => k.replace(/-/g, '')
  const stamp = (k: Key, min: number) => {
    const d = fromKey(k)
    d.setHours(0, min, 0, 0)
    const p = (n: number) => String(n).padStart(2, '0')
    return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}T${p(d.getHours())}${p(d.getMinutes())}00`
  }
  const dt = new Date().toISOString().replace(/[-:]|\.\d+/g, '')
  const events = tasks.filter((t) => t.date).flatMap((t) => {
    const allDay = t.time === null
    const at = (k: Key) => (allDay ? `;VALUE=DATE:${compact(k)}` : `:${stamp(k, t.time!)}`)
    return [
      'BEGIN:VEVENT', `UID:${t.id}@calpal`, `DTSTAMP:${dt}`, `DTSTART${at(t.date!)}`,
      allDay ? `DTEND;VALUE=DATE:${compact(addDays(t.date!, 1))}` : `DTEND:${stamp(t.date!, t.time! + t.dur)}`,
      `SUMMARY:${esc(t.title)}`,
      ...(t.notes ? [`DESCRIPTION:${esc(t.notes)}`] : []),
      ...(t.project ? [`CATEGORIES:${esc(projects.find((p) => p.id === t.project)?.name ?? '')}`] : []),
      ...(t.repeat !== 'none' ? [`RRULE:${RULE[t.repeat]}`] : []),
      ...t.skip.map((k) => `EXDATE${at(k)}`),
      'END:VEVENT',
    ]
  })
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Calpal//EN', ...events, 'END:VCALENDAR', ''].join('\r\n')
}
