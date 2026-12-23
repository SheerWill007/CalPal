import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, fmtDur, monthKeys, sameMonth, today, type Key } from '../lib/date'
import { box, calm, depth, fitCanvas, FONT, groundText, ISO, path, project, readPaint, unproject, type Cam } from '../lib/iso'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'

const HOUR = 0.42 // world height of an hour
const GAP = 0.045
const INSET = 0.16

interface Plot { key: Key; i: number; j: number; total: number; blocks: { h: number; done: boolean }[]; mins: number }

/** The month as blocks: one stack per day, each block a task, taller for longer. */
export function MonthModel() {
  const tasks = useStore((s) => s.tasks)
  const { theme, weekStart } = useStore((s) => s.settings)
  const date = useUI((s) => s.date)
  const go = useUI((s) => s.go)
  const [hover, setHover] = useState<Key | null>(null)
  const ref = useRef<HTMLCanvasElement>(null)
  const month = date.slice(0, 7)

  const { plots, rows, days } = useMemo(() => {
    const keys = monthKeys(`${month}-01`, weekStart)
    const plots: Plot[] = keys.flatMap((key, n) => {
      if (!sameMonth(key, `${month}-01`)) return []
      const occ = occOn(tasks, key)
      const blocks = occ.map((o) => ({ h: Math.max((o.task.dur / 60) * HOUR, 0.16), done: o.done }))
      return [{ key, i: n % 7, j: Math.floor(n / 7), blocks, total: blocks.reduce((s, b) => s + b.h + GAP, 0), mins: load(occ) }]
    })
    return { plots, rows: keys.length / 7, days: Array.from({ length: 7 }, (_, n) => fmt(keys[n], { weekday: 'narrow' })) }
  }, [tasks, month, weekStart])

  // Everything the animation loop reads lives here, so React never re-renders per frame.
  const st = useRef({
    cam: { yaw: ISO.yaw - 0.5, pitch: 1.1 }, goal: { ...ISO }, rise: new Map<Key, number>(), start: 0, frame: 0,
    last: { yaw: 0, pitch: 1, scale: 1, ox: 0, oy: 0 } as Cam, drag: null as null | { x: number; y: number; yaw: number; pitch: number; moved: boolean },
    draw: () => {},
  })
  useEffect(() => {
    st.current.rise.clear()
    st.current.start = performance.now()
  }, [month])

  useEffect(() => {
    const s = st.current
    const cv = ref.current!
    const now = today()
    let paint = readPaint()

    const draw = (t: number) => {
      s.frame = 0
      const still = calm()
      let busy = false
      for (const k of ['yaw', 'pitch'] as const) {
        const d = s.goal[k] - s.cam[k]
        if (Math.abs(d) < 0.0008 || still) s.cam[k] = s.goal[k]
        else { s.cam[k] += d * 0.09; busy = true }
      }
      for (const p of plots) {
        const cur = s.rise.get(p.key) ?? 0
        const d = p.total - cur
        if (still || Math.abs(d) < 0.002) s.rise.set(p.key, p.total)
        else { if (t - s.start > 200 + (p.i + p.j) * 45) s.rise.set(p.key, cur + d * 0.13); busy = true }
      }

      const { ctx, w, h, dpr } = fitCanvas(cv)
      if (!w || !h) return
      const unit: Cam = { ...s.cam, scale: 1, ox: 0, oy: 0 }
      const pts = [0, 7].flatMap((x) => [0, rows + 0.5].map((y) => project(unit, x, y, -0.1)))
      for (const p of plots) pts.push(project(unit, p.i + 0.5, p.j + 0.5, p.total + 0.3))
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const scale = Math.min((w - 48) / (x1 - x0), (h - 90) / (y1 - y0))
      const c: Cam = { ...s.cam, scale, ox: w / 2 - ((x0 + x1) / 2) * scale, oy: h / 2 + 12 - ((y0 + y1) / 2) * scale }
      s.last = c

      ctx.textBaseline = 'alphabetic'
      if (s.cam.pitch > 0.25) {
        ctx.textAlign = 'center'
        ctx.fillStyle = paint.soft
        days.forEach((d, i) => groundText(ctx, c, dpr, d, i + 0.5, rows + 0.42, 0.26))
      }
      for (const p of plots) {
        path(ctx, [[0.07, 0.07], [0.93, 0.07], [0.93, 0.93], [0.07, 0.93]].map(([a, b]) => project(c, p.i + a, p.j + b)))
        ctx.fillStyle = p.key === hover ? paint.ground.left : paint.ground.top
        ctx.fill()
        if (!p.total && s.cam.pitch > 0.25) {
          ctx.fillStyle = p.key === now ? paint.hot.left : paint.soft
          groundText(ctx, c, dpr, String(+p.key.slice(8)), p.i + 0.5, p.j + 0.6, 0.27)
        }
      }

      for (const p of [...plots].sort((a, b) => depth(c, a.i, a.j) - depth(c, b.i, b.j))) {
        const k = p.total ? (s.rise.get(p.key) ?? 0) / p.total : 0
        let z = 0
        for (const b of p.blocks) {
          const m = p.key === now && !b.done ? paint.hot : b.done ? paint.done : paint.plan
          if (k > 0.01) box(ctx, c, p.i + INSET, p.j + INSET, z, p.i + 1 - INSET, p.j + 1 - INSET, z + b.h * k, { ...m, stroke: m.edge, line: 0.8 })
          z += (b.h + GAP) * k
        }
      }

      // One label: the day under the pointer, otherwise today.
      const p = plots.find((x) => x.key === (hover ?? now))
      if (p && (hover || !busy)) {
        const text = `${p.key === now ? 'Today' : fmt(p.key, { weekday: 'short', day: 'numeric' })}  ${p.mins ? fmtDur(p.mins) : 'Free'}`
        const [px, py] = project(c, p.i + 0.5, p.j + 0.5, s.rise.get(p.key) ?? 0)
        ctx.font = `600 13px ${FONT}`
        const tw = ctx.measureText(text).width + 26
        const bx = Math.min(Math.max(px - tw / 2, 8), w - tw - 8)
        const by = Math.max(py - 48, 6)
        ctx.shadowColor = 'rgba(0,0,0,.16)'
        ctx.shadowBlur = 14
        ctx.shadowOffsetY = 3
        ctx.fillStyle = paint.card
        ctx.beginPath()
        ctx.roundRect(bx, by, tw, 30, 15)
        ctx.fill()
        ctx.shadowColor = 'transparent'
        ctx.fillStyle = paint.text
        ctx.textAlign = 'center'
        ctx.textBaseline = 'middle'
        ctx.fillText(text, bx + tw / 2, by + 15.500)
      }
      if (busy) kick()
    }
    const kick = () => { s.frame ||= requestAnimationFrame(draw) }
    s.draw = kick
    kick()
    document.fonts?.ready.then(kick)
    const ro = new ResizeObserver(kick)
    ro.observe(cv)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const recolour = () => requestAnimationFrame(() => { paint = readPaint(); kick() })
    mq.addEventListener('change', recolour)
    return () => { ro.disconnect(); mq.removeEventListener('change', recolour); cancelAnimationFrame(s.frame); s.frame = 0 }
  }, [plots, rows, days, hover, theme])

  const hit = (e: React.PointerEvent): Key | null => {
    const c = st.current.last
    const r = ref.current!.getBoundingClientRect()
    const [mx, my] = [e.clientX - r.left, e.clientY - r.top]
    for (const p of [...plots].sort((a, b) => depth(c, b.i, b.j) - depth(c, a.i, a.j))) {
      if (!p.total) continue
      const pts = [0, p.total].flatMap((z) => [[INSET, INSET], [1 - INSET, INSET], [1 - INSET, 1 - INSET], [INSET, 1 - INSET]].map(([a, b]) => project(c, p.i + a, p.j + b, z)))
      const xs = pts.map((q) => q[0])
      const ys = pts.map((q) => q[1])
      if (mx >= Math.min(...xs) && mx <= Math.max(...xs) && my >= Math.min(...ys) && my <= Math.max(...ys)) return p.key
    }
    const [gx, gy] = unproject(c, mx, my)
    return plots.find((p) => p.i === Math.floor(gx) && p.j === Math.floor(gy))?.key ?? null
  }

  return (
    <div className="model">
      <canvas
        ref={ref} role="img"
        aria-label={`${fmt(date, { month: 'long' })} in 3D: ${plots.filter((p) => p.mins).length} days have tasks. The month view has the same information.`}
        style={{ cursor: hover ? 'pointer' : 'grab' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          st.current.drag = { x: e.clientX, y: e.clientY, ...st.current.goal, moved: false }
        }}
        onPointerMove={(e) => {
          const d = st.current.drag
          if (!d) { const k = hit(e); if (k !== hover) setHover(k); return }
          const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
          if (!d.moved && Math.hypot(dx, dy) < 5) return
          d.moved = true
          st.current.goal = { yaw: Math.min(1.35, Math.max(-1.35, d.yaw - dx * 0.007)), pitch: Math.min(Math.PI / 2, Math.max(0.3, d.pitch + dy * 0.006)) }
          st.current.draw()
        }}
        onPointerUp={(e) => {
          const d = st.current.drag
          st.current.drag = null
          if (d && !d.moved) { const k = hit(e); if (k) go('month', k) }
        }}
        onPointerCancel={() => { st.current.drag = null }}
        onPointerLeave={() => setHover(null)}
      />
      <p className="caption">{plots.every((p) => !p.mins) && !sharedToken ? 'Add a task and its day starts to rise.' : 'The taller the day, the fuller it is. Drag to look around.'}</p>
    </div>
  )
}
