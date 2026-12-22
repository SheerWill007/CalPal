import { fmtDur, fmtTime } from '../lib/date'
import { useStore, useUI } from '../lib/store'
import type { Occ } from '../lib/types'
import { Swatch, Tick, useHatch } from './bits'

/** One task as a line in a list. Draggable onto a day or the timeline. */
export function Row({ occ }: { occ: Occ }) {
  const { task, date, done } = occ
  const h24 = useStore((s) => s.settings.h24)
  const hatch = useHatch(task.project)
  return (
    <li
      className="row"
      data-done={done || undefined}
      draggable
      onDragStart={(e) => { e.dataTransfer.setData('text/calpal', `${task.id}|${date}`); e.dataTransfer.effectAllowed = 'move' }}
    >
      <Tick occ={occ} />
      <button onClick={() => useUI.getState().edit(occ)}>
        <Swatch hatch={hatch} />
        <span className="row-title">{task.flag && <i className="flag" aria-label="Priority" />}{task.title}</span>
        <span className="mono">{task.time !== null ? fmtTime(task.time, h24) : fmtDur(task.dur)}</span>
      </button>
    </li>
  )
}
