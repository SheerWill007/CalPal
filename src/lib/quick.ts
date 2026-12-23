import { fmtInline, today, type Key } from './date'
import { parseQuick } from './parse'
import { sharedToken, useStore, useUI } from './store'
import { blankTask } from './tasks'
import type { Blueprint, Project, Task } from './types'

/** Reads a typed line. Without a day in it, the task lands on `day` (null means no date). */
export function readLine(text: string, day: Key | null) {
  const p = parseQuick(text, today(), useStore.getState().projects)
  const date = p.date === undefined ? day ?? (p.time !== undefined || p.repeat ? today() : null) : p.date
  const task: Partial<Task> = { ...p, date, time: date ? p.time ?? null : null, dur: p.dur ?? (p.time === undefined ? 30 : 60) }
  return { parsed: p, task }
}
export function addLine(text: string, day: Key | null, said?: string) {
  const { task } = readLine(text, day)
  if (!task.title || sharedToken) return false
  useStore.getState().saveTask(blankTask(task))
  if (said) useUI.getState().toast(said)
  else if (task.date !== day) useUI.getState().toast(task.date ? `Added to ${fmtInline(task.date)}` : 'Added without a date')
  return true
}

const slug = (p: Project) => p.name.toLowerCase().replace(/\s+/g, '')
/** A task the way someone would type it. */
export function toLine(t: Task, projects: Project[]) {
  const p = projects.find((x) => x.id === t.project)
  const time = t.time === null ? '' : ` ${Math.floor(t.time / 60)}:${String(t.time % 60).padStart(2, '0')}`
  return `${t.title}${time} ${t.dur}m${p ? ` #${slug(p)}` : ''}${t.flag ? ' !' : ''}`
}
/** Adds a blueprint's tasks to a day, with a way back. */
export function applyBlueprint(b: Blueprint, day: Key) {
  const made = b.lines.split('\n').map((l) => l.trim()).filter(Boolean).map((l) => blankTask({ ...readLine(l, day).task })).filter((t) => t.title)
  const ids = new Set(made.map((t) => t.id))
  useStore.setState((s) => ({ tasks: [...s.tasks, ...made] }))
  useUI.getState().toast(`${b.name}: ${made.length} ${made.length === 1 ? 'task' : 'tasks'} added to ${fmtInline(day)}`, () => useStore.setState((s) => ({ tasks: s.tasks.filter((t) => !ids.has(t.id)) })))
}
