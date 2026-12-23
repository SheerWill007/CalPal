import type { Key } from './date'

export type Repeat = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly'
export interface Step { id: string; text: string; done: boolean }
export interface Task {
  id: string
  title: string
  notes: string
  /** null = unscheduled */
  date: Key | null
  /** minutes from midnight, null = any time that day */
  time: number | null
  dur: number
  project: string | null
  flag: boolean
  repeat: Repeat
  steps: Step[]
  done: boolean
  /** repeats only: dates completed, and dates removed from the series */
  doneOn: Key[]
  skip: Key[]
}
export const HATCHES = ['diag', 'cross', 'dots', 'horiz', 'vert', 'grid', 'back', 'solid'] as const
/** Named after the patterns projects first had. Each now stands for a colour, see styles.css. */
export type Hatch = (typeof HATCHES)[number]
export interface Project { id: string; name: string; hatch: Hatch }
export interface Habit { id: string; name: string; days: Key[] }
export interface Session { id: string; at: number; min: number; task: string | null }
/** Follows the person to every device, and tells the server when to send things. */
export interface Prefs {
  accent: 'orange' | 'green' | 'magenta'
  weekStart: 0 | 1
  h24: boolean
  /** minutes before a task's start to remind */
  lead: number
  digest: boolean
  /** minutes from midnight */
  digestAt: number
  tz: string
}
/** Prefs plus what belongs to this device alone. */
export interface Settings extends Prefs {
  theme: 'system' | 'light' | 'dark'
  sound: boolean
  notify: boolean
}
export interface Timer {
  mode: 'focus' | 'break'
  minutes: number
  /** epoch ms while running, otherwise null */
  endsAt: number | null
  leftMs: number
  task: string | null
}
/** A task as it appears on one particular day. */
export interface Occ { task: Task; date: Key; done: boolean }
