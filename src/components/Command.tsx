import { useMemo, useState } from 'react'
import { CalendarDays, Plus, Search, SlidersHorizontal } from 'lucide-react'
import { fmtDur, fmtInline, fmtRelative, fmtTime, today } from '../lib/date'
import { addLine, readLine } from '../lib/quick'
import { useStore, useUI } from '../lib/store'
import { Dialog, Dot } from './bits'

const REPEAT = { none: '', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week', monthly: 'Every month' }

/** One field to add, find or jump. */
export function Command() {
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const { tasks, projects, settings } = useStore()
  const { date, view, go, edit, create } = useUI()
  const close = () => useUI.setState({ command: false })
  const base = view === 'day' || view === 'month' ? date : today()
  const { parsed: p, task } = useMemo(() => readLine(text, base), [text, base, projects])

  const seen = task.title ? [
    task.date ? fmtRelative(task.date) : 'No date', p.time !== undefined && task.date && fmtTime(p.time, settings.h24), p.dur !== undefined && fmtDur(p.dur),
    p.project && projects.find((x) => x.id === p.project)?.name, p.repeat && REPEAT[p.repeat], p.flag && 'Important',
  ].filter(Boolean) as string[] : []

  const q = text.trim().toLowerCase()
  const found = q.length > 1
    ? tasks.filter((t) => `${t.title} ${t.notes}`.toLowerCase().includes(q)).sort((a, b) => Number(a.done) - Number(b.done) || (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 5) : []
  const items = [
    ...(task.title ? [
      { id: 'add', icon: <Plus size={18} />, label: `Add “${task.title}”`, hint: '', run: () => { addLine(text, base); if (task.date === base) useUI.getState().toast(`Added to ${fmtInline(base)}`) } },
      { id: 'more', icon: <SlidersHorizontal size={18} />, label: 'Add details', hint: '', run: () => create(task) },
    ] : []),
    ...(p.date && !task.title ? [{ id: 'go', icon: <CalendarDays size={18} />, label: `Go to ${fmtInline(p.date)}`, hint: '', run: () => go('day', p.date!) }] : []),
    ...found.map((t) => ({ id: t.id, icon: <Dot id={t.project} />, label: t.title, hint: t.done ? 'Done' : t.date ? fmtRelative(t.date) : 'No date', run: () => edit(t) })),
  ]
  const sel = Math.min(at, items.length - 1)
  const run = (i: number) => { const it = items[i]; if (!it) return; close(); it.run() }

  return (
    <Dialog className="command" label="Add or find a task" onClose={close}>
      <div className="command-field">
        <Search size={21} aria-hidden />
        <input
          autoFocus role="combobox" aria-expanded={items.length > 0} aria-controls="cmd-list" aria-activedescendant={items[sel] && `cmd-${items[sel].id}`}
          aria-label="Add or find a task" placeholder="Add or find a task" value={text}
          onChange={(e) => { setText(e.target.value); setAt(0) }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') { e.preventDefault(); setAt((sel + 1) % Math.max(items.length, 1)) }
            if (e.key === 'ArrowUp') { e.preventDefault(); setAt((sel - 1 + items.length) % Math.max(items.length, 1)) }
            if (e.key === 'Enter') { e.preventDefault(); run(sel) }
          }}
        />
      </div>
      {seen.length > 0 && <p className="seen" aria-live="polite">{seen.map((s) => <span key={s}>{s}</span>)}</p>}
      {items.length > 0 ? (
        <ul id="cmd-list" role="listbox" aria-label="Results">
          {items.map((it, i) => (
            <li key={it.id} id={`cmd-${it.id}`} role="option" aria-selected={i === sel} onPointerMove={() => setAt(i)} onClick={() => run(i)}>
              <span className="lead">{it.icon}</span><span>{it.label}</span><small>{it.hint}</small>
            </li>
          ))}
        </ul>
      ) : <p className="hint">Try “Lunch with Sam friday 1pm”</p>}
    </Dialog>
  )
}
