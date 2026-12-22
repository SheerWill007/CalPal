import { useEffect, useLayoutEffect } from 'react'
import { flushSync } from 'react-dom'
import { Building2, CalendarDays, Columns3, Moon, PanelTop, Plus, Rows3, Settings2, Sun, X } from 'lucide-react'
import { fmt, nowMinutes, today } from './lib/date'
import { useStore, useUI, VIEWS, type View } from './lib/store'
import { occOn } from './lib/tasks'
import { calm } from './lib/iso'
import { Logo } from './components/bits'
import { BoardView } from './components/BoardView'
import { Command } from './components/Command'
import { DayView } from './components/DayView'
import { Editor } from './components/Editor'
import { FocusView } from './components/FocusView'
import { MonthView } from './components/MonthView'
import { shift } from './components/Period'
import { SettingsPanel } from './components/SettingsPanel'
import { WeekView } from './components/WeekView'
import { clock, leftMs, toggleTimer, useTick, useTimerEngine } from './components/useTimer'

const NAV: Record<View, { label: string; icon: typeof Moon }> = {
  month: { label: 'Month', icon: CalendarDays },
  week: { label: 'Week', icon: Columns3 },
  day: { label: 'Day', icon: Rows3 },
  board: { label: 'Board', icon: PanelTop },
  focus: { label: 'Focus', icon: Building2 },
}
const SCREEN = { month: MonthView, week: WeekView, day: DayView, board: BoardView, focus: FocusView }

const isDark = () => document.documentElement.dataset.theme === 'dark'
function applyTheme() {
  const { theme, accent } = useStore.getState().settings
  const dark = theme === 'dark' || (theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  document.documentElement.dataset.accent = accent
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', dark ? '#12294d' : '#ebece8')
}
applyTheme()

function flipTheme() {
  const run = () => flushSync(() => useStore.getState().setSettings({ theme: isDark() ? 'light' : 'dark' }))
  if (!document.startViewTransition || calm()) run()
  else document.startViewTransition(run)
}

function useReminders() {
  const on = useStore((s) => s.settings.notify)
  useEffect(() => {
    if (!on) return
    let last = nowMinutes()
    const id = setInterval(() => {
      const now = nowMinutes()
      if (now !== last) for (const o of occOn(useStore.getState().tasks, today()))
        if (!o.done && o.task.time !== null && o.task.time > last && o.task.time <= now) new Notification(o.task.title, { body: 'Starts now' })
      last = now
    }, 10000)
    return () => clearInterval(id)
  }, [on])
}

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const ui = useUI.getState()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !ui.editor && !ui.settingsOpen) { e.preventDefault(); useUI.setState({ command: true }); return }
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (t.closest('input, textarea, select, dialog') || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (key === 'n' || key === '/') { e.preventDefault(); useUI.setState({ command: true }) }
      else if (key >= '1' && key <= '5') ui.go(VIEWS[+key - 1])
      else if (key === 't') ui.go(ui.view, today())
      else if (key === 'd') flipTheme()
      else if ((key === 'arrowleft' || key === 'arrowright') && ['month', 'week', 'day'].includes(ui.view)) ui.go(ui.view, shift(ui.view, ui.date, key === 'arrowleft' ? -1 : 1))
      else if (key === ' ' && ui.view === 'focus' && !t.closest('button, a')) { e.preventDefault(); toggleTimer() }
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [])
}

export function App() {
  const { view, date, editor, command, settingsOpen, toasts, dismiss } = useUI()
  const sample = useStore((s) => s.sample)
  const theme = useStore((s) => s.settings.theme)
  const accent = useStore((s) => s.settings.accent)
  useTimerEngine()
  useReminders()
  useShortcuts()
  useEffect(() => {
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', applyTheme)
    return () => mq.removeEventListener('change', applyTheme)
  }, [])
  useLayoutEffect(applyTheme, [theme, accent])
  useEffect(() => {
    document.title = `${view === 'board' || view === 'focus' ? NAV[view].label : fmt(date, view === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' })} | Calpal`
  }, [view, date])
  const Screen = SCREEN[view]

  return (
    <div className="frame">
      <header className="top">
        <a className="brand" href={`#month/${today()}`} aria-label="Calpal, this month"><Logo /><span>Calpal</span></a>
        <nav aria-label="Views">
          {VIEWS.map((v) => {
            const Icon = NAV[v].icon
            return (
              <a key={v} href={`#${v}/${date}`} aria-current={view === v ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.6} aria-hidden /><span>{NAV[v].label}</span>{v === 'focus' && <Running />}
              </a>
            )
          })}
        </nav>
        <button className="top-icon" aria-label="Switch between paper and blueprint" onClick={flipTheme}><Moon size={18} className="when-light" /><Sun size={18} className="when-dark" /></button>
        <button className="top-icon" aria-label="Settings" onClick={() => useUI.setState({ settingsOpen: true })}><Settings2 size={18} /></button>
        <button className="top-add" onClick={() => useUI.setState({ command: true })}><Plus size={18} aria-hidden /><span>Add or find</span><kbd>N</kbd></button>
      </header>
      {sample && (
        <div className="sample">
          <p>This is a sample calendar so you can look around.</p>
          <button onClick={() => useStore.getState().clearSample()}>Start with my own</button>
          <button className="icon" aria-label="Keep the sample and hide this message" onClick={() => useStore.setState({ sample: false })}><X size={16} /></button>
        </div>
      )}
      <main><Screen /></main>
      {editor && <Editor key={editor.task.id} />}
      {command && <Command />}
      {settingsOpen && <SettingsPanel />}
      <div className="toasts" role="status">
        {toasts.map((t) => (
          <div key={t.id} className="toast">
            <span>{t.text}</span>
            {t.undo && <button onClick={() => { t.undo!(); dismiss(t.id) }}>Undo</button>}
          </div>
        ))}
      </div>
    </div>
  )
}

function Running() {
  const timer = useStore((s) => s.timer)
  useTick(1000)
  return timer.endsAt ? <span className="running mono">{clock(leftMs(timer))}</span> : null
}
