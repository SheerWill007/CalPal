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
  /** the day a one-off task was finished, which can differ from the day it was planned for */
  doneAt: Key | null
}
/** Named after the patterns projects first had. Each now stands for a colour; palette.ts explains the order. */
export const HATCHES = ['diag', 'dots', 'horiz', 'grid', 'solid', 'vert', 'cross', 'back'] as const
export type Hatch = (typeof HATCHES)[number]
export interface Project { id: string; name: string; hatch: Hatch }
export interface Habit { id: string; name: string; days: Key[]; hatch?: Hatch }
/** A set of tasks to use again, written one per line the way you would type them. */
export interface Blueprint { id: string; name: string; hatch: Hatch; lines: string }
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
  /** floors to build each day */
  goal: number
  /** the last day that was planned, and the last one wrapped up */
  planned: Key | null
  wrapped: Key | null
  /** milestones already celebrated */
  unlocked: string[]
  /** a push in the evening if nothing has been finished yet */
  nudge: boolean
  nudgeAt: number
}
/** Prefs plus what belongs to this device alone. */
export interface Settings extends Prefs {
  theme: 'system' | 'light' | 'dark'
  sound: boolean
  notify: boolean
  /** what plays while focusing */
  ambient: Ambient
}
export type Ambient = 'off' | 'rain' | 'waves' | 'deep'
export interface Timer {
  mode: 'focus' | 'break'
  minutes: number
  /** epoch ms while running, otherwise null */
  endsAt: number | null
  leftMs: number
  task: string | null
  /** focus rounds finished today; every fourth earns a longer break */
  round: number
  /** the focus length to come back to after a break */
  length: number
}
/** A task as it appears on one particular day. */
export interface Occ { task: Task; date: Key; done: boolean }
