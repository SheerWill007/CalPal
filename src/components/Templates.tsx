import { useState } from 'react'
import { ChevronDown, Plus } from 'lucide-react'
import { fmtInline, today } from '../lib/date'
import { applyBlueprint, toLine } from '../lib/quick'
import { useStore, useUI } from '../lib/store'
import { occOn, uid } from '../lib/tasks'
import { HATCHES, type Blueprint } from '../lib/types'
import { CloseButton, Dialog } from './bits'

const count = (b: Blueprint) => b.lines.split('\n').filter((l) => l.trim()).length

/** Days worth repeating. One task per line, written the way you would type it. */
export function Templates() {
  const { blueprints, tasks, projects, set } = useStore()
  const { view, date } = useUI()
  const [open, setOpen] = useState<string | null>(null)
  const day = view === 'day' || view === 'month' ? date : today()
  const occ = occOn(tasks, day)
  const close = () => useUI.setState({ templatesOpen: false })
  const change = (id: string, p: Partial<Blueprint>) => set({ blueprints: blueprints.map((b) => (b.id === id ? { ...b, ...p } : b)) })
  const add = (p: Partial<Blueprint>) => {
    const b: Blueprint = { id: uid(), name: 'New template', hatch: HATCHES[blueprints.length % HATCHES.length], lines: '', ...p }
    set({ blueprints: [...blueprints, b] })
    setOpen(b.id)
  }
  return (
    <Dialog className="sheet" label="Templates" onClose={close}>
      <div className="sheet-in">
        <header><h2>Templates</h2><CloseButton onClick={close} /></header>
        <div className="sheet-body">
          <p className="quiet">Good days, ready to use again.</p>
          <ul className="templates">
            {blueprints.map((b) => (
              <li key={b.id} className={`c-${b.hatch}`}>
                <div>
                  <button className="template-open" aria-expanded={open === b.id} onClick={() => setOpen(open === b.id ? null : b.id)}><b>{b.name}</b><small>{count(b)} {count(b) === 1 ? 'task' : 'tasks'}</small><ChevronDown size={16} aria-hidden /></button>
                  <button className="btn" disabled={!count(b)} onClick={() => { applyBlueprint(b, day); close() }}>Add to {fmtInline(day)}</button>
                </div>
                {open === b.id && (
                  <div className="template-edit">
                    <input aria-label="Name" value={b.name} onChange={(e) => change(b.id, { name: e.target.value })} />
                    <textarea aria-label="Tasks, one per line" rows={5} placeholder={'One task per line, like\nDeep work 9:00 90m #work !'} value={b.lines} onChange={(e) => change(b.id, { lines: e.target.value })} />
                    <button className="link red" onClick={() => { set({ blueprints: blueprints.filter((x) => x.id !== b.id) }); useUI.getState().toast(`${b.name} deleted`, () => set({ blueprints })) }}>Delete</button>
                  </div>
                )}
              </li>
            ))}
          </ul>
          <div className="list">
            {occ.length > 0 && <button onClick={() => add({ name: `A good ${new Date(`${day}T12:00`).toLocaleDateString('en-GB', { weekday: 'long' })}`, lines: occ.map((o) => toLine(o.task, projects)).join('\n') })}>Save {fmtInline(day)} as a template</button>}
            <button onClick={() => add({})}><Plus size={17} aria-hidden />New template</button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
