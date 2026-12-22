import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { fmtDur, fmtInline } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import { uid } from '../lib/tasks'
import type { Repeat, Task } from '../lib/types'
import { CloseButton, Dialog, Seg, Swatch } from './bits'

const LENGTHS = [15, 30, 45, 60, 90, 120, 180, 240]
const toInput = (m: number | null) => (m === null ? '' : `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)

export function Editor() {
  const { task, on, isNew } = useUI((s) => s.editor)!
  const { projects, saveTask, remove } = useStore()
  const [t, setT] = useState<Task>(task)
  const [step, setStep] = useState('')
  const up = (p: Partial<Task>) => setT((x) => ({ ...x, ...p }))
  const close = () => useUI.setState({ editor: null })
  const repeats = !isNew && task.repeat !== 'none'

  const withStep = () => (step.trim() ? [...t.steps, { id: uid(), text: step.trim(), done: false }] : t.steps)
  const save = () => {
    if (!t.title.trim()) return
    const time = t.date ? t.time : null
    saveTask({ ...t, title: t.title.trim(), steps: withStep(), time, dur: Math.min(t.dur, 1440 - (time ?? 0)), repeat: t.date ? t.repeat : 'none' })
    if (isNew) useUI.getState().toast(t.date ? `Added to ${fmtInline(t.date)}` : 'Added to the board')
    close()
  }

  return (
    <Dialog className="sheet" label={isNew ? 'New task' : 'Edit task'} onClose={close}>
      <form
        onSubmit={(e) => { e.preventDefault(); save() }}
        onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save() } }}
      >
        <header><h2>{isNew ? 'New task' : 'Edit task'}</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">
          <textarea
            className="title-input" autoFocus rows={1} required aria-label="Title" placeholder="What needs doing?"
            value={t.title} onChange={(e) => up({ title: e.target.value.replace(/\n/g, '') })}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); save() } }}
          />
          {repeats && <p className="note">This task repeats. Changes here apply to every repeat. To change one day only, drag it in the calendar.</p>}
          <div className="fields">
            <label className="field"><span>{t.repeat === 'none' ? 'Date' : 'Starts'}</span>
              <input type="date" value={t.date ?? ''} onChange={(e) => up({ date: e.target.value || null })} />
            </label>
            <label className="field"><span>Time</span>
              <input type="time" step={300} disabled={!t.date} value={toInput(t.time)} onChange={(e) => {
                const [h, m] = e.target.value.split(':').map(Number)
                up({ time: e.target.value ? h * 60 + m : null })
              }} />
            </label>
            <label className="field"><span>Length</span>
              <select value={t.dur} onChange={(e) => up({ dur: +e.target.value })}>
                {[...new Set([...LENGTHS, t.dur])].sort((a, b) => a - b).map((n) => <option key={n} value={n}>{fmtDur(n)}</option>)}
              </select>
            </label>
            <label className="field"><span>Repeats</span>
              <select value={t.repeat} disabled={!t.date} onChange={(e) => up({ repeat: e.target.value as Repeat })}>
                <option value="none">Never</option><option value="daily">Every day</option><option value="weekdays">Weekdays</option>
                <option value="weekly">Every week</option><option value="monthly">Every month</option>
              </select>
            </label>
          </div>
          <div className="field" role="group" aria-label="Project"><span>Project</span>
            <div className="picks">
              {projects.map((p) => (
                <button key={p.id} type="button" aria-pressed={t.project === p.id} onClick={() => up({ project: t.project === p.id ? null : p.id })}><Swatch hatch={p.hatch} />{p.name}</button>
              ))}
            </div>
          </div>
          <div className="field"><span>Priority</span>
            <Seg label="Priority" value={t.flag} options={[[false, 'Normal'], [true, 'High']]} onChange={(flag) => up({ flag })} />
          </div>
          <div className="field"><span>Steps</span>
            <ul className="steps">
              {t.steps.map((s) => (
                <li key={s.id}>
                  <input type="checkbox" checked={s.done} aria-label={`${s.text}, done`} onChange={() => up({ steps: t.steps.map((x) => (x.id === s.id ? { ...x, done: !x.done } : x)) })} />
                  <input value={s.text} aria-label="Step" onChange={(e) => up({ steps: t.steps.map((x) => (x.id === s.id ? { ...x, text: e.target.value } : x)) })} />
                  <button type="button" className="icon" aria-label={`Remove step ${s.text}`} onClick={() => up({ steps: t.steps.filter((x) => x.id !== s.id) })}><X size={15} /></button>
                </li>
              ))}
              <li>
                <Plus size={15} aria-hidden />
                <input value={step} placeholder="Add a step" aria-label="Add a step" onChange={(e) => setStep(e.target.value)} onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.metaKey && !e.ctrlKey) { e.preventDefault(); up({ steps: withStep() }); setStep('') }
                }} />
              </li>
            </ul>
          </div>
          <label className="field"><span>Notes</span>
            <textarea rows={4} value={t.notes} onChange={(e) => up({ notes: e.target.value })} />
          </label>
        </div>
        <footer>
          {!isNew && (repeats
            ? <>
                {on && <button type="button" className="btn" onClick={() => { remove(task, on); close() }}>Delete this one</button>}
                <button type="button" className="btn" onClick={() => { remove(task); close() }}>Delete all</button>
              </>
            : <button type="button" className="btn" onClick={() => { remove(task); close() }}>Delete</button>)}
          <button className="btn solid" disabled={!t.title.trim()}>{isNew ? 'Add task' : 'Save changes'}</button>
        </footer>
      </form>
    </Dialog>
  )
}
