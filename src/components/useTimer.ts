import { useEffect, useReducer } from 'react'
import { play } from '../lib/extras'
import { useStore, useUI } from '../lib/store'
import { uid } from '../lib/tasks'
import type { Timer } from '../lib/types'

export const leftMs = (t: Timer) => (t.endsAt ? Math.max(0, t.endsAt - Date.now()) : t.leftMs)
export const clock = (ms: number) => {
  const s = Math.ceil(ms / 1000)
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`
}

export const setTimer = (p: Partial<Timer>) => useStore.setState((s) => ({ timer: { ...s.timer, ...p } }))
export const resetTimer = (mode: Timer['mode'], minutes: number) => setTimer({ mode, minutes, endsAt: null, leftMs: minutes * 6e4 })
export function toggleTimer() {
  const { timer } = useStore.getState()
  if (timer.endsAt) setTimer({ endsAt: null, leftMs: leftMs(timer) })
  else setTimer({ endsAt: Date.now() + timer.leftMs })
}

function finish() {
  const { timer, sessions, settings } = useStore.getState()
  if (!timer.endsAt) return
  const focus = timer.mode === 'focus'
  if (focus) useStore.setState({ sessions: [...sessions, { id: uid(), at: timer.endsAt, min: timer.minutes, task: timer.task }] })
  resetTimer(focus ? 'break' : 'focus', focus ? 5 : 25)
  const text = focus ? `${timer.minutes} minutes built. Take a break.` : 'Break over. Ready for the next one?'
  useUI.getState().toast(text)
  if (settings.sound) play('finish')
  if (settings.notify && 'Notification' in window && Notification.permission === 'granted') new Notification('Calpal', { body: text })
}

/** Ends the timer on time, even if the page was closed or asleep when it ran out. */
export function useTimerEngine() {
  const endsAt = useStore((s) => s.timer.endsAt)
  useEffect(() => {
    if (!endsAt) return
    const check = () => { if (Date.now() >= endsAt) finish() }
    check()
    const id = setInterval(check, 500)
    return () => clearInterval(id)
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
