import { useRef, useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { today } from '../lib/date'
import { disablePush, enablePush, useAccount } from '../lib/account'
import { download } from '../lib/extras'
import { toICS } from '../lib/ics'
import { sampleData, sampleProjects } from '../lib/sample'
import { readBackup, useStore, useUI } from '../lib/store'
import { uid } from '../lib/tasks'
import { HATCHES } from '../lib/types'
import { CloseButton, Dialog, Seg, Swatch } from './bits'

export function SettingsPanel() {
  const s = useStore()
  const { settings, setSettings, set, projects, habits, tasks, sessions, notes } = s
  const toast = useUI((u) => u.toast)
  const close = () => useUI.setState({ settingsOpen: false })
  const file = useRef<HTMLInputElement>(null)
  const [project, setProject] = useState('')
  const [habit, setHabit] = useState('')
  const [wipe, setWipe] = useState(false)

  const { state, push } = useAccount()
  const signedIn = state === 'in'
  const [why, setWhy] = useState('')
  const notify = async (on: boolean) => {
    setWhy('')
    if (on) setWhy((await enablePush()) ?? '')
    else await disablePush()
  }

  return (
    <Dialog className="sheet" label="Settings" onClose={close}>
      <div className="sheet-in">
        <header><h2>Settings</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">
          <div className="opt"><span>Theme</span><Seg label="Theme" value={settings.theme} options={[['light', 'Paper'], ['dark', 'Blueprint'], ['system', 'System']]} onChange={(theme) => setSettings({ theme })} /></div>
          <div className="opt"><span>Marker</span>
            <div className="marks" role="group" aria-label="Marker colour">
              {(['orange', 'green', 'magenta'] as const).map((a) => <button key={a} data-accent={a} aria-label={a} aria-pressed={settings.accent === a} onClick={() => setSettings({ accent: a })} />)}
            </div>
          </div>
          <div className="opt"><span>Week starts</span><Seg label="Week starts" value={settings.weekStart} options={[[1, 'Monday'], [0, 'Sunday']]} onChange={(weekStart) => setSettings({ weekStart })} /></div>
          <div className="opt"><span>Clock</span><Seg label="Clock" value={settings.h24} options={[[true, '14:30'], [false, '2:30pm']]} onChange={(h24) => setSettings({ h24 })} /></div>
          <div className="opt"><span>Sounds</span><Seg label="Sounds" value={settings.sound} options={[[true, 'On'], [false, 'Off']]} onChange={(sound) => setSettings({ sound })} /></div>
          <div className="opt"><span>Reminders<small>{push ? 'On this device, even when CalPal is closed' : signedIn ? 'On this device' : state === 'out' ? 'While CalPal is open. Sign in to get them when it’s closed.' : 'While CalPal is open'}</small></span><Seg label="Reminders" value={settings.notify} options={[[true, 'On'], [false, 'Off']]} onChange={notify} /></div>
          {why && <p className="note" role="alert">{why}</p>}
          {settings.notify && (
            <label className="opt"><span>Remind me</span>
              <select className="short" value={settings.lead} onChange={(e) => setSettings({ lead: +e.target.value })}>
                {[[0, 'At the start'], [5, '5 min before'], [10, '10 min before'], [15, '15 min before'], [30, '30 min before'], [60, '1 hour before']].map(([v, t]) => <option key={v} value={v}>{t}</option>)}
              </select>
            </label>
          )}

          <h3>Projects</h3>
          <ul className="edit-list">
            {projects.map((p) => (
              <li key={p.id}>
                <button className="hatch-pick" aria-label={`Change pattern for ${p.name}`} title="Change pattern" onClick={() => set({ projects: projects.map((x) => (x.id === p.id ? { ...x, hatch: HATCHES[(HATCHES.indexOf(x.hatch) + 1) % HATCHES.length] } : x)) })}><Swatch hatch={p.hatch} /></button>
                <input value={p.name} aria-label="Project name" onChange={(e) => set({ projects: projects.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x)) })} />
                <button className="icon" aria-label={`Delete ${p.name}`} onClick={() => {
                  set({ projects: projects.filter((x) => x.id !== p.id) })
                  toast(`${p.name} deleted. Its tasks are kept.`, () => set({ projects }))
                }}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
          <form className="inline" onSubmit={(e) => {
            e.preventDefault()
            if (!project.trim()) return
            const free = HATCHES.find((h) => !projects.some((p) => p.hatch === h)) ?? 'diag'
            set({ projects: [...projects, { id: uid(), name: project.trim(), hatch: free }] })
            setProject('')
          }}><input value={project} placeholder="New project" aria-label="New project" onChange={(e) => setProject(e.target.value)} /><button className="icon" aria-label="Add project"><Plus size={16} /></button></form>

          <h3>Habits</h3>
          <ul className="edit-list">
            {habits.map((h) => (
              <li key={h.id}>
                <input value={h.name} aria-label="Habit name" onChange={(e) => set({ habits: habits.map((x) => (x.id === h.id ? { ...x, name: e.target.value } : x)) })} />
                <button className="icon" aria-label={`Delete ${h.name}`} onClick={() => { set({ habits: habits.filter((x) => x.id !== h.id) }); toast(`${h.name} deleted`, () => set({ habits })) }}><Trash2 size={15} /></button>
              </li>
            ))}
          </ul>
          <form className="inline" onSubmit={(e) => {
            e.preventDefault()
            if (!habit.trim()) return
            set({ habits: [...habits, { id: uid(), name: habit.trim(), days: [] }] })
            setHabit('')
          }}><input value={habit} placeholder="New habit" aria-label="New habit" onChange={(e) => setHabit(e.target.value)} /><button className="icon" aria-label="Add habit"><Plus size={16} /></button></form>

          <h3>Your data</h3>
          <p className="quiet">{signedIn ? 'Saved on this device and in your account.' : `Everything is stored in this browser only. ${state === 'out' ? 'Sign in to sync it, or export' : 'Export'} a backup to move it.`} <a href="/privacy.html" target="_blank" rel="noreferrer">Privacy</a></p>
          <div className="actions">
            <button className="btn" onClick={() => download(`calpal-${today()}.json`, JSON.stringify({ app: 'calpal', tasks, projects, habits, sessions, notes }, null, 2), 'application/json')}>Export backup</button>
            <button className="btn" onClick={() => file.current!.click()}>Import backup</button>
            <button className="btn" onClick={() => download('calpal.ics', toICS(tasks, projects, settings.tz), 'text/calendar')}>Export .ics</button>
            <input ref={file} type="file" accept="application/json,.json" hidden onChange={async (e) => {
              const f = e.target.files?.[0]
              e.target.value = ''
              if (!f) return
              const before = { tasks, projects, habits, sessions, notes }
              try { s.replaceAll(readBackup(await f.text())); toast('Backup imported', () => s.replaceAll(before, s.sample)) }
              catch { toast('That file isn’t a CalPal backup. Choose a .json file exported from here.') }
            }} />
          </div>
          <div className="actions">
            {wipe
              ? <>
                  {signedIn && <p className="note">This also clears your calendar on every other device.</p>}
                  <button className="btn solid" onClick={() => { s.replaceAll({ tasks: [], projects: sampleProjects, habits: [], sessions: [], notes: {} }); setWipe(false); close() }}>Delete everything</button>
                  <button className="btn" onClick={() => setWipe(false)}>Keep it</button>
                </>
              : <>
                  <button className="btn" onClick={() => (s.sample ? (s.clearSample(), close()) : setWipe(true))}>{s.sample ? 'Clear the sample' : 'Delete everything'}</button>
                  {tasks.length === 0 && !signedIn && <button className="btn" onClick={() => { s.replaceAll(sampleData(), true); close() }}>Load sample</button>}
                </>}
          </div>

          <h3>Shortcuts</h3>
          <dl className="keys">
            {[['N', 'Add or find'], ['1–5', 'Switch view'], ['← →', 'Previous, next'], ['T', 'Today'], ['D', 'Paper or blueprint'], ['Space', 'Start or pause focus']].map(([k, v]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{v}</dd></div>)}
          </dl>
        </div>
      </div>
    </Dialog>
  )
}
