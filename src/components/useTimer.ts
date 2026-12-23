import { useEffect, useReducer } from 'react'
import { keep, setAmbient } from '../lib/ambient'
import { play } from '../lib/extras'
import { today, toKey } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { uid } from '../lib/tasks'
import type { Timer } from '../lib/types'

export const leftMs = (t: Timer) => (t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.leftMs)
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export const setTimer = (p: Partial<Timer>) => useStore.setState((s) => ({ timer: { ...s.timer, ...p } }))
export const resetTimer = (mode: Timer['mode'], minutes: number) => setTimer({ mode, minutes, endsAt: null, leftMs: minutes * 6e4, ...(mode === 'focus' && { length: minutes }) })
export function toggleTimer() {
  const { timer, sessions } = useStore.getState()
  useUI.setState({ ended: null })
  if (timer.endsAt) setTimer({ endsAt: null, leftMs: leftMs(timer) })
  else setTimer({ endsAt: Date.now() + timer.leftMs, ...(!sessions.some((s) => toKey(new Date(s.at)) === today()) && { round: 0 }) })
}
/** Straight into the next stretch, without stopping at the start button. */
export function startNow(mode: Timer['mode'], minutes: number) { resetTimer(mode, minutes); toggleTimer() }
/** Opens the focus page with this task ready to start. */
export function focusOn(task: string | null) {
  const { timer } = useStore.getState()
  const fresh = !timer.endsAt && timer.leftMs === timer.minutes * 6e4
  if (fresh && timer.mode === 'break') resetTimer('focus', timer.length)
  if (!timer.endsAt) setTimer({ task })
  useUI.setState({ ended: null })
  useUI.getState().go('focus')
}
const save = (min: number, at: number, task: string | null) => useStore.setState((s) => ({ sessions: [...s.sessions, { id: uid(), at, min, task }] }))

/** Stops before the end. The time already put in still counts. */
export function endEarly() {
  const { timer } = useStore.getState()
  const min = Math.floor(timer.minutes - leftMs(timer) / 6e4)
  if (timer.mode === 'focus' && min >= 5) { save(min, Date.now(), timer.task); useUI.getState().toast(`${min} minutes saved`) }
  resetTimer('focus', timer.length)
}

function finish() {
  const { timer, settings } = useStore.getState()
  if (!timer.endsAt) return
  const focus = timer.mode === 'focus'
  const round = focus ? timer.round + 1 : timer.round
  if (focus) save(timer.minutes, timer.endsAt, timer.task)
  const next = focus ? (round % 4 === 0 ? 15 : 5) : timer.length
  setTimer({ mode: focus ? 'break' : 'focus', minutes: next, endsAt: null, leftMs: next * 6e4, round })
  const text = focus ? `${timer.minutes} minutes done. Time for a break.` : 'Break over. Ready for the next round?'
  if (focus) useUI.setState({ ended: { min: timer.minutes, task: timer.task } })
  if (!focus || useUI.getState().view !== 'focus') useUI.getState().toast(text)
  if (settings.sound) play('finish')
  if (settings.notify && 'Notification' in window && Notification.permission === 'granted') new Notification('CalPal', { body: text })
}

/** Ends the timer on time, even if the page was closed or asleep when it ran out, and keeps the sound with it. */
export function useTimerEngine() {
  const endsAt = useStore((s) => s.timer.endsAt)
  const mode = useStore((s) => s.timer.mode)
  const ambient = useStore((s) => s.settings.ambient)
  useEffect(() => {
    if (!endsAt) return
    const check = () => { if (Date.now() >= endsAt) finish() }
    check()
    const id = setInterval(check, 500)
    return () => clearInterval(id)
  }, [endsAt])
  useEffect(() => {
    if (endsAt && mode === 'focus') { keep(); setAmbient(ambient) } else if (!endsAt) return () => {}
    return () => setAmbient('off')
  }, [endsAt, mode, ambient])
  useEffect(() => { // keep the screen on while the tower goes up
    if (!endsAt || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let over = false
    const ask = () => { if (!document.hidden) navigator.wakeLock.request('screen').then((l) => { if (over) void l.release(); else lock = l }).catch(() => {}) }
    ask()
    document.addEventListener('visibilitychange', ask)
    return () => { over = true; void lock?.release(); document.removeEventListener('visibilitychange', ask) }
  }, [endsAt])
}

/** Re-renders the caller while the timer runs. */
export function useTick(ms: number) {
  const running = useStore((s) => s.timer.endsAt !== null)
  const [, bump] = useReducer((n: number) => n + 1, 0)
  useEffect(() => {
    if (!running) return
    const id = setInterval(bump, ms)
    return () => clearInterval(id)
  }, [running, ms])
}
