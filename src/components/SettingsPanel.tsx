import { useRef, useState } from 'react'
import { Plus, X } from 'lucide-react'
import { habitHue } from '../lib/build'
import { today } from '../lib/date'
import { disablePush, enablePush, useAccount } from '../lib/account'
import { download } from '../lib/extras'
import { toICS } from '../lib/ics'
import { starterBlueprints, starterProjects } from '../lib/sample'
import { readBackup, useStore, useUI } from '../lib/store'
import { uid } from '../lib/tasks'
import { HATCHES } from '../lib/types'
import { HUE_NAME } from '../lib/palette'
import { CloseButton, Dialog, Dot, Seg, Stepper, Switch } from './bits'

export function SettingsPanel() {
  const s = useStore()
  const { settings, setSettings, set, projects, habits, tasks, sessions, notes, blueprints } = s
  const toast = useUI((u) => u.toast)
  const close = () => useUI.setState({ settingsOpen: false })
  const file = useRef<HTMLInputElement>(null)
  const [project, setProject] = useState('')
  const [habit, setHabit] = useState('')
  const [wipe, setWipe] = useState(false)
  const { state } = useAccount()
  const signedIn = state === 'in'
  const [why, setWhy] = useState('')
  const notify = async (on: boolean) => { setWhy(''); if (on) setWhy((await enablePush()) ?? ''); else await disablePush() }
  const empty = () => { s.replaceAll({ tasks: [], projects: starterProjects, habits: [], sessions: [], notes: {}, blueprints: starterBlueprints }); setWipe(false); close() }

  return (
    <Dialog className="sheet" label="Settings" onClose={close}>
      <div className="sheet-in">
        <header><h2>Settings</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">
          <div className="list">
            <div><span>Daily goal<small>Tasks, habits and focus all count</small></span><Stepper label="Daily goal" value={settings.goal} min={1} max={12} onChange={(goal) => setSettings({ goal })} /></div>
            <div><span>Appearance</span><Seg label="Appearance" value={settings.theme} options={[['light', 'Light'], ['dark', 'Dark'], ['system', 'Auto']]} onChange={(theme) => setSettings({ theme })} /></div>
            <label><span>Week starts on</span><select value={settings.weekStart} onChange={(e) => setSettings({ weekStart: +e.target.value as 0 | 1 })}><option value={1}>Monday</option><option value={0}>Sunday</option></select></label>
            <div><span>24-hour time</span><Switch label="24-hour time" on={settings.h24} onChange={(h24) => setSettings({ h24 })} /></div>
            <div><span>Sounds</span><Switch label="Sounds" on={settings.sound} onChange={(sound) => setSettings({ sound })} /></div>
            <div><span>Reminders</span><Switch label="Reminders" on={settings.notify} onChange={notify} /></div>
            {settings.notify && (
              <label><span>Remind me</span><select value={settings.lead} onChange={(e) => setSettings({ lead: +e.target.value })}>
                {[[0, 'When it starts'], [5, '5 min before'], [10, '10 min before'], [30, '30 min before'], [60, '1 hour before']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select></label>
            )}
            {settings.notify && <div><span>Evening nudge<small>Only if nothing is finished yet</small></span><Switch label="Evening nudge" on={settings.nudge} onChange={(nudge) => setSettings({ nudge })} /></div>}
            {settings.notify && settings.nudge && (
              <label><span>Nudge me at</span><input type="time" value={`${String(Math.floor(settings.nudgeAt / 60)).padStart(2, '0')}:${String(settings.nudgeAt % 60).padStart(2, '0')}`}
                onChange={(e) => { const [h, m] = e.target.value.split(':').map(Number); if (e.target.value) setSettings({ nudgeAt: h * 60 + m }) }} /></label>
            )}
            <button onClick={() => { close(); useUI.setState({ templatesOpen: true }) }}>Templates</button>
          </div>
          {why ? <p className="note" role="alert">{why}</p> : settings.notify && !signedIn && <p className="note">Reminders show while CalPal is open.{state === 'out' && ' Sign in to get them when it’s closed.'}</p>}

          <h3>Projects</h3>
          <ul className="list">
            {projects.map((p) => (
              <li key={p.id}>
                <button className="dot-pick" aria-label={`${p.name} is ${HUE_NAME[p.hatch].toLowerCase()}. Change colour`} title="Change colour" onClick={() => set({ projects: projects.map((x) => (x.id === p.id ? { ...x, hatch: HATCHES[(HATCHES.indexOf(x.hatch) + 1) % HATCHES.length] } : x)) })}><Dot id={p.id} /></button>
                <input value={p.name} aria-label="Project name" onChange={(e) => set({ projects: projects.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) })} />
                <button className="round" aria-label={`Delete ${p.name}`} onClick={() => { set({ projects: projects.filter((x) => x.id !== p.id) }); toast(`${p.name} deleted. Its tasks are kept.`, () => set({ projects })) }}><X size={15} /></button>
              </li>
            ))}
            <li><form className="add-line" onSubmit={(e) => {
              e.preventDefault()
              if (!project.trim()) return
              set({ projects: [...projects, { id: uid(), name: project.trim(), hatch: HATCHES.find((h) => !projects.some((p) => p.hatch === h)) ?? 'diag' }] })
              setProject('')
            }}><Plus size={18} aria-hidden /><input value={project} placeholder="Add a project" aria-label="Add a project" onChange={(e) => setProject(e.target.value)} /></form></li>
          </ul>

          <h3>Habits</h3>
          <ul className="list">
            {habits.map((h, i) => (
              <li key={h.id}>
                <button className={`dot-pick c-${habitHue(h, i)}`} aria-label={`${h.name} is ${HUE_NAME[habitHue(h, i)].toLowerCase()}. Change colour`} title="Change colour" onClick={() => set({ habits: habits.map((x) => (x.id === h.id ? { ...x, hatch: HATCHES[(HATCHES.indexOf(habitHue(h, i)) + 1) % HATCHES.length] } : x)) })}><i className="dot" aria-hidden /></button>
                <input value={h.name} aria-label="Habit name" onChange={(e) => set({ habits: habits.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)) })} />
                <button className="round" aria-label={`Delete ${h.name}`} onClick={() => { set({ habits: habits.filter((x) => x.id !== h.id) }); toast(`${h.name} deleted`, () => set({ habits })) }}><X size={15} /></button>
              </li>
            ))}
            <li><form className="add-line" onSubmit={(e) => {
              e.preventDefault()
              if (!habit.trim()) return
              set({ habits: [...habits, { id: uid(), name: habit.trim(), days: [], hatch: habitHue({ id: '', name: '', days: [] }, habits.length) }] })
              setHabit('')
            }}><Plus size={18} aria-hidden /><input value={habit} placeholder="Add a habit" aria-label="Add a habit" onChange={(e) => setHabit(e.target.value)} /></form></li>
          </ul>

          <h3>Your data</h3>
          <div className="list">
            <button onClick={() => download(`calpal-${today()}.json`, JSON.stringify({ app: 'calpal', tasks, projects, habits, sessions, notes, blueprints }, null, 2), 'application/json')}>Save a backup</button>
            <button onClick={() => file.current!.click()}>Restore a backup</button>
            <button onClick={() => download('calpal.ics', toICS(tasks, projects, settings.tz), 'text/calendar')}>Export as a calendar file</button>
            {s.sample
              ? <button onClick={() => { s.clearSample(); close() }}>Clear the sample tasks</button>
              : <button className="red" onClick={() => setWipe(true)}>Delete everything</button>}
          </div>
          {wipe && (
            <div className="note" role="alert">
              <p>Delete all tasks, habits and notes{signedIn ? ' on all your devices' : ''}? This can’t be undone.</p>
              <div className="actions"><button className="btn danger" onClick={empty}>Delete everything</button><button className="btn" onClick={() => setWipe(false)}>Cancel</button></div>
            </div>
          )}
          <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            const before = { tasks, projects, habits, sessions, notes, blueprints }
            try { s.replaceAll(readBackup(await f.text())); toast('Backup restored', () => s.replaceAll(before, s.sample)) }
            catch { toast('That file isn’t a CalPal backup.') }
          }} />
          <p className="quiet">{signedIn ? 'Saved on this device and in your account.' : 'Saved only on this device.'} <a href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
        </div>
      </div>
    </Dialog>
  )
}
