import { fmtInline, today, type Key } from './date'
import { parseQuick } from './parse'
import { sharedToken, useStore, useUI } from './store'
import { blankTask } from './tasks'
import type { Task } from './types'

/** Reads a typed line. Without a day in it, the task lands on `day` (null means no date). */
export function readLine(text: string, day: Key | null) {
  const p = parseQuick(text, today(), useStore.getState().projects)
  const date = p.date === undefined ? day ?? (p.time !== undefined || p.repeat ? today() : null) : p.date
  const task: Partial<Task> = { ...p, date, time: date ? p.time ?? null : null, dur: p.dur ?? (p.time === undefined ? 30 : 60) }
  return { parsed: p, task }
}
export function addLine(text: string, day: Key | null) {
  const { task } = readLine(text, day)
  if (!task.title || sharedToken) return false
  useStore.getState().saveTask(blankTask(task))
  if (task.date !== day) useUI.getState().toast(task.date ? `Added to ${fmtInline(task.date)}` : 'Added without a date')
  return true
}
