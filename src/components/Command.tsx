import { useMemo, useState } from 'react'
import { CalendarDays, CornerDownLeft, Plus, SlidersHorizontal } from 'lucide-react'
import { fmtDur, fmtInline, fmtRelative, fmtShort, fmtTime, today } from '../lib/date'
import { parseQuick } from '../lib/parse'
import { useStore, useUI } from '../lib/store'
import { blankTask } from '../lib/tasks'
import { Dialog, Swatch } from './bits'

const REPEAT = { none: '', daily: 'Every day', weekdays: 'Weekdays', weekly: 'Every week', monthly: 'Every month' }

/** One field to add, find or jump. */
export function Command() {
  const [text, setText] = useState('')
  const [at, setAt] = useState(0)
  const { tasks, projects, saveTask, settings } = useStore()
  const { date, view, go, edit, create, toast } = useUI()
  const close = () => useUI.setState({ command: false })
  // In week and day views, a task without a date lands on the day you are looking at.
  const base = view === 'day' ? date : today()

  const p = useMemo(() => parseQuick(text, today(), projects), [text, projects])
  const { title, ...fields } = p
  const when = p.date === undefined ? base : p.date
  const project = projects.find((x) => x.id === p.project)
  const draft = { ...fields, title, date: when, time: when ? p.time ?? null : null, dur: p.dur ?? (p.time === undefined ? 30 : 60) }

  const q = text.trim().toLowerCase()
  const found = q.length > 1
    ? tasks.filter((t) => `${t.title} ${t.notes}`.toLowerCase().includes(q)).sort((a, b) => Number(a.done) - Number(b.done) || (b.date ?? '').localeCompare(a.date ?? '')).slice(0, 6)
    : []
  const items = [
    ...(title ? [
      { id: 'add', icon: <Plus size={16} />, label: `Add “${title}”`, hint: when ? fmtRelative(when) : 'Unscheduled', run: () => { saveTask(blankTask(draft)); toast(when ? `Added to ${fmtInline(when)}` : 'Added to the board') } },
      { id: 'more', icon: <SlidersHorizontal size={16} />, label: 'Add with more details', hint: '', run: () => create(draft) },
    ] : []),
    ...(p.date && !title ? [{ id: 'go', icon: <CalendarDays size={16} />, label: `Go to ${fmtInline(p.date)}`, hint: '', run: () => go('day', p.date!) }] : []),
    ...found.map((t) => ({
      id: t.id, icon: <Swatch hatch={projects.find((x) => x.id === t.project)?.hatch} />, label: t.title,
      hint: t.done ? 'Done' : t.date ? fmtShort(t.date) : 'Unscheduled', run: () => edit(t),
    })),
  ]
  const sel = Math.min(at, items.length - 1)
  const run = (i: number) => { const it = items[i]; if (!it) return; close(); it.run() }

  return (
    <Dialog className="command" label="Add or find a task" onClose={close}>
      <input
        autoFocus
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls="cmd-list"
        aria-activedescendant={items[sel] && `cmd-${items[sel].id}`}
        aria-label="Add or find a task"
        placeholder="Site visit fri 14:00 2h #studio"
        value={text}
        onChange={(e) => { setText(e.target.value); setAt(0) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setAt((sel + 1) % Math.max(items.length, 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setAt((sel - 1 + items.length) % Math.max(items.length, 1)) }
          if (e.key === 'Enter') { e.preventDefault(); run(sel) }
        }}
      />
      <dl className="parsed" aria-live="polite">
        <div data-on={p.date !== undefined || undefined}><dt>Date</dt><dd>{when ? fmtRelative(when) : 'Someday'}</dd></div>
        <div data-on={p.time !== undefined || undefined}><dt>Time</dt><dd>{p.time !== undefined && when ? fmtTime(p.time, settings.h24) : 'Any time'}</dd></div>
        <div data-on={p.dur !== undefined || undefined}><dt>Length</dt><dd>{fmtDur(draft.dur)}</dd></div>
        <div data-on={!!project || undefined}><dt>Project</dt><dd>{project ? <><Swatch hatch={project.hatch} />{project.name}</> : 'None'}</dd></div>
        <div data-on={!!p.repeat || p.flag || undefined}><dt>Extra</dt><dd>{[p.repeat && REPEAT[p.repeat], p.flag && 'High priority'].filter(Boolean).join(', ') || 'None'}</dd></div>
      </dl>
      {items.length > 0 ? (
        <ul id="cmd-list" role="listbox" aria-label="Results">
          {items.map((it, i) => (
            <li key={it.id} id={`cmd-${it.id}`} role="option" aria-selected={i === sel} onPointerMove={() => setAt(i)} onClick={() => run(i)}>
              {it.icon}<span>{it.label}</span><span className="mono">{it.hint}</span>{i === sel && <CornerDownLeft size={14} aria-hidden />}
            </li>
          ))}
        </ul>
      ) : (
        <p className="hint">Type a task with its day, time, length and #project in any order. Add ! for priority, or “every monday” to repeat. Type a date alone to jump there.</p>
      )}
    </Dialog>
  )
}
