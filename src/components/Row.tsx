import { Play } from 'lucide-react'
import { fmtDur, fmtRelative, fmtTime, today } from '../lib/date'
import { sharedToken, useStore, useUI } from '../lib/store'
import type { Occ } from '../lib/types'
import { Dot, Tick, useProject } from './bits'
import { focusOn } from './useTimer'

/** One task in a list. `dated` adds its day, for lists that span several; `next` is the one to do now. */
export function Row({ occ, dated, next }: { occ: Occ; dated?: boolean; next?: boolean }) {
  const { task, date, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const project = useProject(task.project)
  const steps = task.steps.length > 0 && `${task.steps.filter((s) => s.done).length} of ${task.steps.length} steps`
  const when = [dated && task.date && fmtRelative(date), task.time !== null && fmtTime(task.time, h24)].filter(Boolean).join(', ')
  const now = today()
  return (
    <li
      className={`row c-${project?.hatch ?? 'none'}`} data-done={done || undefined} data-next={next || undefined} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${task.id}|${date}`); e.dataTransfer.effectAllowed = 'move' }}
    >
      <Tick occ={occ} />
      <button className="row-body" onClick={() => useUI.getState().edit(task.date ? occ : task)}>
        <span className="row-title"><span>{task.flag && <b className="bang" aria-label="Important">!</b>}{task.title}</span></span>
        <span className="row-meta">
          {when && <span data-late={(dated && !done && task.date !== null && date < now) || undefined}>{when}</span>}
          <span>{fmtDur(task.dur)}</span>
          {project && <span><Dot id={project.id} />{project.name}</span>}
          {steps && <span>{steps}</span>}
        </span>
      </button>
      {!done && date <= now && !sharedToken && <button className="round go" aria-label={`Focus on ${task.title}`} title="Focus on this" onClick={() => focusOn(task.id)}><Play size={15} fill="currentColor" strokeWidth={0} aria-hidden /></button>}
    </li>
  )
}
