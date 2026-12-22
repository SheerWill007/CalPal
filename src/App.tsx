import { useEffect, useLayoutEffect } from 'react'
import { flushSync } from 'react-dom'
import { Building2, CalendarDays, Cloud, CloudAlert, CloudCheck, Columns3, Moon, PanelTop, Plus, Rows3, Settings2, Sun, X } from 'lucide-react'
import { fmt, fmtDur, nowMinutes, today } from './lib/date'
import { sharedToken, useStore, useUI, VIEWS, type View } from './lib/store'
import { startAccount, useAccount } from './lib/account'
import { occOn } from './lib/tasks'
import { calm } from './lib/iso'
import { Logo } from './components/bits'
import { AccountPanel } from './components/AccountPanel'
import { BoardView } from './components/BoardView'
import { Command } from './components/Command'
import { DayView } from './components/DayView'
import { Editor } from './components/Editor'
import { FocusView } from './components/FocusView'
import { MonthView } from './components/MonthView'
import { shift } from './components/Period'
import { SettingsPanel } from './components/SettingsPanel'
import { useShared } from './components/Shared'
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
void startAccount()

function flipTheme() {
  const run = () => flushSync(() => useStore.getState().setSettings({ theme: isDark() ? 'light' : 'dark' }))
  if (!document.startViewTransition || calm()) run()
  else document.startViewTransition(run)
}

function useReminders() {
  const { notify, lead } = useStore((s) => s.settings)
  const pushed = useAccount((s) => s.push) // the server already reminds this device
  const on = notify && !pushed
  useEffect(() => {
    if (!on) return
    let last = nowMinutes()
    const id = setInterval(() => {
      const now = nowMinutes()
      if (now !== last) for (const o of occOn(useStore.getState().tasks, today()))
        if (!o.done && o.task.time !== null && o.task.time - lead > last && o.task.time - lead <= now) new Notification(o.task.title, { body: lead ? `In ${fmtDur(lead)}` : 'Starts now' })
      last = now
    }, 10000)
    return () => clearInterval(id)
  }, [on, lead])
}

function useShortcuts() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      const ui = useUI.getState()
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k' && !document.querySelector('dialog[open]') && !sharedToken) { e.preventDefault(); useUI.setState({ command: true }); return }
      if (e.metaKey || e.ctrlKey || e.altKey || e.defaultPrevented) return
      if (t.closest('input, textarea, select, dialog') || document.querySelector('dialog[open]')) return
      const key = e.key.toLowerCase()
      if (sharedToken && /^[n/45 ]$/.test(key)) return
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
  const { view: wanted, date, editor, command, settingsOpen, accountOpen, toasts, dismiss } = useUI()
  const shared = useShared()
  const single = shared && 'day' in shared && shared.day !== null
  const views = VIEWS.filter((v) => !sharedToken || (!single && v !== 'board' && v !== 'focus'))
  const view = single ? 'day' : views.includes(wanted) ? wanted : 'month'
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
    document.title = `${view === 'board' || view === 'focus' ? NAV[view].label : fmt(date, view === 'month' ? { month: 'long', year: 'numeric' } : { day: 'numeric', month: 'long' })} | CalPal`
  }, [view, date])
  const Screen = SCREEN[view]

  if (sharedToken && (!shared || 'error' in shared)) return (
    <div className="frame lost"><Logo /><p>{shared ? shared.error : 'Opening the calendar'}</p>{shared && <a className="btn solid" href="/">Go to CalPal</a>}</div>
  )

  return (
    <div className="frame" data-shared={!!sharedToken || undefined}>
      <header className="top">
        <a className="brand" href={sharedToken ? '/' : `#month/${today()}`} aria-label={sharedToken ? 'CalPal' : 'CalPal, this month'}><Logo /><span>CalPal</span></a>
        <nav aria-label="Views">
          {views.map((v) => {
            const Icon = NAV[v].icon
            return (
              <a key={v} href={`#${v}/${date}`} aria-current={view === v ? 'page' : undefined}>
                <Icon size={18} strokeWidth={1.6} aria-hidden /><span>{NAV[v].label}</span>{v === 'focus' && <Running />}
              </a>
            )
          })}
        </nav>
        <button className="top-icon" aria-label="Switch between paper and blueprint" onClick={flipTheme}><Moon size={18} className="when-light" /><Sun size={18} className="when-dark" /></button>
        {!sharedToken && <AccountButton />}
        {!sharedToken && <button className="top-icon" aria-label="Settings" onClick={() => useUI.setState({ settingsOpen: true })}><Settings2 size={18} /></button>}
        {!sharedToken && <button className="top-add" onClick={() => useUI.setState({ command: true })}><Plus size={18} aria-hidden /><span>Add or find</span><kbd>N</kbd></button>}
      </header>
      {shared && 'title' in shared && <div className="sample"><p><b>{shared.title}</b></p><a className="make" href="/">Make your own</a></div>}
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
      {accountOpen && <AccountPanel />}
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

function AccountButton() {
  const { state, sync } = useAccount()
  if (state === 'none' || state === 'checking') return null
  const Icon = state === 'out' ? Cloud : sync === 'offline' || sync === 'error' ? CloudAlert : CloudCheck
  return (
    <button className="top-icon top-account" aria-label={state === 'out' ? 'Sign in' : `Account, ${sync === 'idle' ? 'synced' : sync}`} data-busy={sync === 'busy' || undefined} onClick={() => useUI.setState({ accountOpen: true })}>
      <Icon size={18} aria-hidden />{state === 'out' && <span>Sign in</span>}
    </button>
  )
}

function Running() {
  const timer = useStore((s) => s.timer)
  useTick(1000)
  return timer.endsAt ? <span className="running mono">{clock(leftMs(timer))}</span> : null
}
