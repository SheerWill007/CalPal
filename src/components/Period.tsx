import { ChevronLeft, ChevronRight } from 'lucide-react'
import { addDays, addMonths, today, type Key } from '../lib/date'
import { useUI, type View } from '../lib/store'

export const shift = (view: View, date: Key, n: number) =>
  view === 'month' ? addMonths(date, n) : addDays(date, view === 'week' ? 7 * n : n)

/** Previous / Today / Next for the current view. */
export function Period() {
  const { view, date, go } = useUI()
  const unit = view === 'month' ? 'month' : view === 'week' ? 'week' : 'day'
  return (
    <div className="period">
      <button aria-label={`Previous ${unit}`} onClick={() => go(view, shift(view, date, -1))}><ChevronLeft size={18} /></button>
      <button onClick={() => go(view, today())}>Today</button>
      <button aria-label={`Next ${unit}`} onClick={() => go(view, shift(view, date, 1))}><ChevronRight size={18} /></button>
    </div>
  )
}
