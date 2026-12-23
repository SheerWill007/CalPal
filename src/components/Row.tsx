import { fmtRelative, fmtTime, today } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import type { Occ } from '../lib/types'
import { Dot, Tick, useProject } from './bits'

/** One task in a list. `dated` adds its day, for lists that span several. */
export function Row({ occ, dated }: { occ: Occ; dated?: boolean }) {
  const { task, date, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const project = useProject(task.project)
  const steps = task.steps.length > 0 && `${task.steps.filter((s) => s.done).length} of ${task.steps.length} steps`
  const when = [dated && task.date && fmtRelative(date), task.time !== null && fmtTime(task.time, h24)].filter(Boolean).join(', ')
  return (
    <li
      className="row" data-done={done || undefined} draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${task.id}|${date}`); e.dataTransfer.effectAllowed = 'move' }}
    >
      <Tick occ={occ} />
      <button className="row-body" onClick={() => useUI.getState().edit(task.date ? occ : task)}>
        <span className="row-title">{task.flag && <b className="bang" aria-label="Important">!</b>}{task.title}</span>
        {(when || project || steps) && (
          <span className="row-meta">
            {when && <span data-late={(dated && !done && task.date !== null && date < today()) || undefined}>{when}</span>}
            {project && <span><Dot id={project.id} />{project.name}</span>}
            {steps && <span>{steps}</span>}
          </span>
        )}
      </button>
    </li>
  )
}
