import { useMemo, useRef, useState } from 'react'
import { ANGLES, MonthSheet, type Angle, type DayLot, type MonthProps } from '../drawing/month'
import { fmt, monthKeys, sameMonth, today, type Key } from '../lib/date'
import { useStore } from '../lib/store'
import { Seg } from './bits'
import { Drawing } from './Drawing'

type Day = Pick<DayLot, 'storeys' | 'note'>
/** A month as a site model. Drag to turn it, click a day to choose it. */
export function MonthModel({ month, day, chosen = null, label, legend, onPick, onOpen }: {
  month: Key; day: (k: Key) => Day; chosen?: Key | null; label: string; legend?: boolean; onPick?: (k: Key) => void; onOpen?: (k: Key) => void
}) {
  const weekStart = useStore((s) => s.settings.weekStart)
  const sheet = useRef<MonthSheet>(null)
  const drag = useRef<{ x: number; y: number; yaw: number; pitch: number; moved: boolean } | null>(null)
  const [angle, setAngle] = useState<Angle | ''>('Model')
  const props = useMemo<MonthProps>(() => {
    const keys = monthKeys(month, weekStart)
    return {
      rows: keys.length / 7, today: today(), chosen,
      weekdays: keys.slice(0, 7).map((k) => fmt(k, { weekday: 'narrow' })),
      lots: keys.flatMap((key, n) => (sameMonth(key, month) ? [{ key, i: n % 7, j: Math.floor(n / 7), label: String(+key.slice(8)), ...day(key) }] : [])),
    }
  }, [month, weekStart, chosen, day])
  const under = (e: React.MouseEvent<HTMLCanvasElement>) => sheet.current?.day(e.nativeEvent.offsetX, e.nativeEvent.offsetY) ?? null
  return (
    <div className="model">
      <Drawing
        of={MonthSheet} sheet={sheet} props={props} label={label}
        onPointerDown={(e) => { if (e.button === 0 && sheet.current) { drag.current = { x: e.clientX, y: e.clientY, ...sheet.current.angle, moved: false }; e.currentTarget.setPointerCapture(e.pointerId) } }}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) { const k = under(e); sheet.current?.point(k); e.currentTarget.style.cursor = k && onPick ? 'pointer' : 'grab'; return }
          if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 5) return
          d.moved = true
          e.currentTarget.style.cursor = 'grabbing'
          setAngle('')
          sheet.current?.aim({ yaw: d.yaw - (e.clientX - d.x) * 0.006, pitch: d.pitch + (e.clientY - d.y) * 0.005 })
        }}
        onPointerUp={(e) => { const d = drag.current; drag.current = null; const k = under(e); if (d && !d.moved && k) onPick?.(k) }}
        onPointerCancel={() => { drag.current = null }}
        onPointerLeave={() => sheet.current?.point(null)}
        onDoubleClick={(e) => { const k = under(e); if (k) onOpen?.(k) }}
      />
      {legend && <p className="legend"><span><i data-on />Done</span><span><i />Planned</span></p>}
      <Seg label="Seen from" value={angle} options={[['Top', 'Top'], ['Model', 'Model'], ['Front', 'Front']]} onChange={(a) => { if (a) { setAngle(a); sheet.current?.aim(ANGLES[a]) } }} />
    </div>
  )
}
