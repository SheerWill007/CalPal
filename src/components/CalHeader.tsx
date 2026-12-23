import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, addMonths, fmt, sameMonth, today, weekKeys, type Key } from '../lib/date'
import { useStore, useUI, type View } from '../lib/store'
import { Seg } from './bits'

export const shift = (view: View, date: Key, n: number) => (view === 'month' ? addMonths(date, n) : addDays(date, view === 'week' ? 7 * n : n))

export function Period() {
  const { view, date, go } = useUI()
  const unit = view === 'month' ? 'month' : view === 'week' ? 'week' : 'day'
  return (
    <div className="period">
      <button className="round" aria-label={`Previous ${unit}`} onClick={() => go(view, shift(view, date, -1))}><ChevronLeft size={19} /></button>
      <button className="pill" onClick={() => go(view, today())}>Today</button>
      <button className="round" aria-label={`Next ${unit}`} onClick={() => go(view, shift(view, date, 1))}><ChevronRight size={19} /></button>
    </div>
  )
}

/** Shared by the month, week and 3D views, which are one place seen three ways. */
export function CalHeader() {
  const { view, date, model, go } = useUI()
  const weekStart = useStore((s) => s.settings.weekStart)
  const week = weekKeys(date, weekStart)
  const at = view === 'week' && !sameMonth(week[0], week[6])
    ? `${fmt(week[0], { month: 'short' })} – ${fmt(week[6], { month: 'short' })}` : fmt(view === 'week' ? week[0] : date, { month: 'long' })
  return (
    <header className="cal-head">
      <h1>{at} <span>{date.slice(0, 4)}</span></h1>
      <Seg
        label="Calendar view" value={view === 'week' ? 'week' : model ? '3d' : 'month'} options={[['month', 'Month'], ['week', 'Week'], ['3d', '3D']]}
        onChange={(v) => { useUI.setState({ model: v === '3d' }); go(v === 'week' ? 'week' : 'month') }}
      />
      <Period />
    </header>
  )
}
