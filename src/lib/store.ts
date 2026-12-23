import { create } from 'zustand'
import { createJSONStorage, persist } from 'zustand/middleware'
import { fmtInline, isKey, today, type Key } from './date'
import { sampleData } from './sample'
import { blankTask, isDone, uid } from './tasks'
import { localTz } from './tz'
import type { Blueprint, Habit, Occ, Project, Session, Settings, Task, Timer } from './types'

export interface Data {
  tasks: Task[]
  projects: Project[]
  habits: Habit[]
  sessions: Session[]
  notes: Record<Key, string>
  blueprints: Blueprint[]
}
interface State extends Data {
  sample: boolean
  settings: Settings
  timer: Timer
  set: (p: Partial<State>) => void
  setSettings: (p: Partial<Settings>) => void
  saveTask: (t: Task) => void
  /** Changes one day's occurrence. A repeat is split off first, so the rest of the series stays put. */
  patchOcc: (o: Pick<Occ, 'task' | 'date'>, p: Partial<Task>) => void
  toggle: (o: Pick<Occ, 'task' | 'date'>) => void
  remove: (t: Task, onlyOn?: Key) => void
  carry: (ids: string[], to: Key) => void
  toggleHabit: (id: string, d: Key) => void
  replaceAll: (d: Data, sample?: boolean) => void
  /** Removes the sample but keeps anything the person added. */
  clearSample: () => void
}

/** Set when someone opens a shared link. That page only looks: nothing is edited or saved. */
export const sharedToken = location.pathname.match(/^\/s\/([\w-]{32})\/?$/)?.[1] ?? null
const nowhere = { getItem: () => null, setItem: () => {}, removeItem: () => {} }

const settings: Settings = {
  theme: 'system', sound: true, notify: false,
  accent: 'orange', weekStart: 1, h24: true, lead: 0, digest: false, digestAt: 420, tz: localTz(), goal: 3, planned: null, wrapped: null, unlocked: [], nudge: false, nudgeAt: 1200, ambient: 'off',
}
const timer: Timer = { mode: 'focus', minutes: 25, endsAt: null, leftMs: 25 * 6e4, task: null, round: 0, length: 25 }

export const useStore = create<State>()(
  persist(
    (set, get) => {
      /** Runs a task change. Undo reverts only what this change touched, so later edits survive. */
      const undoable = (text: string, next: Task[]) => {
        const before = get().tasks
        set({ tasks: next })
        useUI.getState().toast(text, () => {
          const was = new Map(before.map((t) => [t.id, t]))
          const became = new Map(next.map((t) => [t.id, t]))
          const now = get().tasks
          set({
            tasks: [
              ...now.filter((t) => was.has(t.id) || !became.has(t.id)).map((t) => (was.get(t.id) !== became.get(t.id) ? was.get(t.id) ?? t : t)),
              ...before.filter((t) => !became.has(t.id) && !now.some((n) => n.id === t.id)),
            ],
          })
        })
      }
      return {
        ...(sharedToken ? { tasks: [], projects: [], habits: [], sessions: [], notes: {}, blueprints: [] } : sampleData()),
        sample: !sharedToken,
        settings,
        timer,
        set,
        setSettings: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
        saveTask: (t) => set((s) => ({
          tasks: s.tasks.some((x) => x.id === t.id) ? s.tasks.map((x) => (x.id === t.id ? t : x)) : [...s.tasks, t],
        })),
        patchOcc: ({ task, date }, p) => {
          if (sharedToken) return
          const tasks = get().tasks
          const moved = p.date !== undefined && p.date !== date
          const next = task.repeat === 'none'
            ? tasks.map((t) => (t.id === task.id ? { ...t, ...p } : t))
            : [
                ...tasks.map((t) => (t.id === task.id ? { ...t, skip: [...t.skip, date] } : t)),
                { ...task, id: `${task.id}-${uid()}`, repeat: 'none' as const, date, done: isDone(task, date), doneOn: [], skip: [], ...p },
              ]
          if (moved) undoable(p.date ? `Moved to ${fmtInline(p.date)}` : 'Moved to unscheduled', next)
          else set({ tasks: next })
        },
        toggle: ({ task, date }) => sharedToken ? undefined : set((s) => ({
          tasks: s.tasks.map((t) => {
            if (t.id !== task.id) return t
            if (t.repeat === 'none') return { ...t, done: !t.done, doneAt: t.done ? null : today() }
            return { ...t, doneOn: t.doneOn.includes(date) ? t.doneOn.filter((d) => d !== date) : [...t.doneOn, date] }
          }),
        })),
        remove: (task, onlyOn) => {
          const { tasks } = get()
          if (onlyOn) undoable('Deleted this one', tasks.map((t) => (t.id === task.id ? { ...t, skip: [...t.skip, onlyOn] } : t)))
          else undoable(task.repeat === 'none' ? 'Task deleted' : 'All repeats deleted', tasks.filter((t) => t.id !== task.id))
        },
        carry: (ids, to) => undoable(
          `${ids.length} ${ids.length === 1 ? 'task' : 'tasks'} moved to ${fmtInline(to)}`,
          get().tasks.map((t) => (ids.includes(t.id) ? { ...t, date: to } : t)),
        ),
        toggleHabit: (id, d) => set((s) => ({
          habits: s.habits.map((h) => (h.id !== id ? h : { ...h, days: h.days.includes(d) ? h.days.filter((x) => x !== d) : [...h.days, d] })),
        })),
        replaceAll: (d, sample = false) => {
          useUI.setState({ toasts: [] })
          set({ ...d, sample })
        },
        clearSample: () => {
          const { tasks, projects, habits, sessions, notes, blueprints } = get()
          get().replaceAll({
            tasks: tasks.filter((t) => !t.id.startsWith('sample-')),
            projects,
            habits: habits.filter((h) => !h.id.startsWith('sample-')),
            sessions: sessions.filter((s) => !s.id.startsWith('sample-')),
            notes,
            blueprints,
          })
          set((s) => ({ settings: { ...s.settings, planned: null, wrapped: null, unlocked: [] } }))
          useUI.getState().toast('Sample cleared', () => get().replaceAll({ tasks, projects, habits, sessions, notes, blueprints }, true))
        },
      }
    },
    {
      name: 'calpal',
      version: 3,
      // Later versions have a new sample. Swap it in for anyone still looking at an old one.
      migrate: (saved) => {
        const s = saved as State
        if (!s.sample || !s.tasks?.some((t) => t.id.startsWith('sample-'))) return s
        const fresh = sampleData()
        const own = s.tasks.filter((t) => !t.id.startsWith('sample-'))
        return { ...s, ...fresh, tasks: [...fresh.tasks, ...own], projects: [...fresh.projects, ...s.projects.filter((p) => own.some((t) => t.project === p.id))] }
      },
      storage: createJSONStorage(() => (sharedToken ? nowhere : localStorage)),
      // Settings added in later versions get their defaults.
      merge: (saved, fresh) => {
        const s = saved as Partial<State> | undefined
        return { ...fresh, ...s, settings: { ...fresh.settings, ...s?.settings }, timer: { ...fresh.timer, ...s?.timer } }
      },
    },
  ),
)

// Another tab saved: take its version, so two open tabs don't overwrite each other.
if (!sharedToken) window.addEventListener('storage', (e) => { if (e.key === 'calpal' && e.newValue) useStore.persist.rehydrate() })

/** Accepts a backup only if it has the right shape; fills gaps in individual tasks. */
export function readBackup(text: string): Data {
  const d = JSON.parse(text)
  if (d?.app !== 'calpal' || !Array.isArray(d.tasks) || !Array.isArray(d.projects)) throw new Error('not a CalPal backup')
  return {
    tasks: d.tasks.filter((t: Task) => typeof t?.title === 'string').map((t: Task) => ({ ...blankTask(), ...t, date: isKey(t.date ?? undefined) ? t.date : null })),
    projects: d.projects,
    habits: Array.isArray(d.habits) ? d.habits : [],
    sessions: Array.isArray(d.sessions) ? d.sessions : [],
    notes: d.notes && typeof d.notes === 'object' ? d.notes : {},
    blueprints: Array.isArray(d.blueprints) ? d.blueprints : [],
  }
}

export const VIEWS = ['day', 'month', 'week', 'board', 'focus', 'progress'] as const
export type View = (typeof VIEWS)[number]
interface Toast { id: string; text: string; undo?: () => void; milestone?: string }
interface UI {
  view: View
  date: Key
  hover: Key | null
  /** the task being edited; `on` is the day it was opened from */
  editor: { task: Task; on: Key | null; isNew: boolean } | null
  command: boolean
  settingsOpen: boolean
  accountOpen: boolean
  templatesOpen: boolean
  /** the month as a site model, and today as hours instead of a list */
  model: boolean
  hours: boolean
  /** a guided step that is open, and the session that has just ended */
  flow: { kind: 'plan' | 'wrap'; day: Key } | null
  ended: { min: number; task: string | null } | null
  toasts: Toast[]
  go: (view: View, date?: Key) => void
  edit: (o: Pick<Occ, 'task' | 'date'> | Task) => unknown
  create: (p?: Partial<Task>) => unknown
  toast: (text: string, undo?: () => void, milestone?: string) => void
  dismiss: (id: string) => void
}

const readHash = (): Partial<Pick<UI, 'view' | 'date'>> => {
  const [v, d] = location.hash.slice(1).split('/')
  return { ...(VIEWS.includes(v as View) && { view: v as View }), ...(isKey(d) && { date: d }) }
}

export const useUI = create<UI>()((set, get) => ({
  view: 'day',
  date: today(),
  ...readHash(),
  hover: null,
  editor: null,
  command: false,
  settingsOpen: false,
  accountOpen: false,
  templatesOpen: false,
  model: false,
  hours: false,
  flow: null,
  ended: null,
  toasts: [],
  // Set at once: the address changes a moment later, and whatever is typed next must land on the new day.
  go: (view, date = get().date) => { set({ view, date }); location.hash = `${view}/${date}` },
  edit: (o) => sharedToken || set({ editor: 'task' in o ? { task: o.task, on: o.date, isNew: false } : { task: o, on: o.date, isNew: false } }),
  create: (p = {}) => sharedToken || set({ editor: { task: blankTask({ date: get().date, ...p }), on: null, isNew: true } }),
  toast: (text, undo, milestone) => {
    const id = uid()
    set((s) => ({ toasts: [...s.toasts.slice(-2), { id, text, undo, milestone }] }))
    setTimeout(() => get().dismiss(id), undo || milestone ? 7000 : 4000)
  },
  dismiss: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}))
window.addEventListener('hashchange', () => useUI.setState(readHash()))
