import { useEffect, useMemo, useRef, useState } from 'react'
import { fmt, fmtDur, monthKeys, sameMonth, today, type Key } from '../lib/date'
import { band, box, calm, crane, depth, fitCanvas, groundText, ISO, MONO, path, project, readInk, unproject, type Cam } from '../lib/iso'
import { sharedToken, useStore, useUI } from '../lib/store'
import { load, occOn } from '../lib/tasks'

const HALF_HOUR = 0.17 // world height of one floor
const INSET = 0.17
const VIEWS = {
  Top: { yaw: 0, pitch: Math.PI / 2 },
  Model: ISO,
  Front: { yaw: 0, pitch: 0.09 },
}

interface Plot { key: Key; i: number; j: number; total: number; floors: { h: number; done: boolean }[]; mins: number }

/** The month drawn as a building site: one plot per day, one floor per half hour. */
export function MonthModel() {
  const tasks = useStore((s) => s.tasks)
  const { theme, accent, weekStart } = useStore((s) => s.settings)
  const date = useUI((s) => s.date)
  const hover = useUI((s) => s.hover)
  const go = useUI((s) => s.go)
  const [view, setView] = useState<keyof typeof VIEWS | null>('Model')
  const ref = useRef<HTMLCanvasElement>(null)
  const month = date.slice(0, 7)

  const { plots, rows, days } = useMemo(() => {
    const keys = monthKeys(`${month}-01`, weekStart)
    const plots: Plot[] = keys.flatMap((key, n) => {
      if (!sameMonth(key, `${month}-01`)) return []
      const occ = occOn(tasks, key)
      const floors = occ.map((o) => ({ h: (o.task.dur / 30) * HALF_HOUR, done: o.done }))
      return [{ key, i: n % 7, j: Math.floor(n / 7), floors, total: floors.reduce((s, f) => s + f.h, 0), mins: load(occ) }]
    })
    const days = Array.from({ length: 7 }, (_, n) => fmt(keys[n], { weekday: 'narrow' }))
    return { plots, rows: keys.length / 7, days }
  }, [tasks, month, weekStart])

  // Everything the animation loop reads lives here, so React never re-renders per frame.
  const st = useRef({
    cam: { ...VIEWS.Top }, goal: { ...VIEWS.Model }, rise: new Map<Key, number>(), start: 0, frame: 0,
    last: { yaw: 0, pitch: 1, scale: 1, ox: 0, oy: 0 } as Cam, drag: null as null | { x: number; y: number; yaw: number; pitch: number; moved: boolean },
    draw: () => {},
  })

  useEffect(() => { // a new month grows from the ground
    st.current.rise.clear()
    st.current.start = performance.now()
  }, [month])

  useEffect(() => {
    const s = st.current
    const cv = ref.current!
    const now = today()
    const busiest = plots.reduce<Plot | null>((a, p) => (p.mins > (a?.mins ?? 0) ? p : a), null)
    let ink = readInk()

    const draw = (t: number) => {
      s.frame = 0
      const still = calm()
      let busy = false
      for (const k of ['yaw', 'pitch'] as const) {
        const d = s.goal[k] - s.cam[k]
        if (Math.abs(d) < 0.0008 || still) s.cam[k] = s.goal[k]
        else { s.cam[k] += d * 0.1; busy = true }
      }
      for (const p of plots) {
        const cur = s.rise.get(p.key) ?? 0
        const wait = t - s.start < 250 + (p.i + p.j) * 45
        const d = p.total - cur
        if (still || Math.abs(d) < 0.002) s.rise.set(p.key, p.total)
        else { if (!wait) s.rise.set(p.key, cur + d * 0.13); busy = true }
      }

      const { ctx, w, h, dpr } = fitCanvas(cv)
      if (!w || !h) return
      // Fit the plate and the tallest tower into the frame at any angle.
      const unit: Cam = { ...s.cam, scale: 1, ox: 0, oy: 0 }
      const tall = Math.max(1, ...plots.map((p) => p.total)) + 0.9
      const pts = [0, 7].flatMap((x) => [-0.1, rows + 0.55].map((y) => project(unit, x, y, -0.15)))
      for (const p of plots) pts.push(project(unit, p.i + 0.5, p.j + 0.5, p.total + 0.35))
      pts.push(project(unit, 3.5, 0, tall))
      const xs = pts.map((p) => p[0])
      const ys = pts.map((p) => p[1])
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
      const scale = Math.min((w - 56) / (x1 - x0), (h - 84) / (y1 - y0))
      const c: Cam = { ...s.cam, scale, ox: w / 2 - ((x0 + x1) / 2) * scale, oy: h / 2 + 4 - ((y0 + y1) / 2) * scale }
      s.last = c

      // Plate and plot lines
      box(ctx, c, -0.12, -0.12, -0.14, 7.12, rows + 0.12, 0, { top: ink.paper, left: ink.side, right: ink.shade, stroke: ink.ink })
      ctx.strokeStyle = ink.line
      ctx.lineWidth = 1
      for (let i = 0; i <= 7; i++) { path(ctx, [project(c, i, 0), project(c, i, rows)], false); ctx.stroke() }
      for (let j = 0; j <= rows; j++) { path(ctx, [project(c, 0, j), project(c, 7, j)], false); ctx.stroke() }
      const inMonth = new Set(plots.map((p) => p.j * 7 + p.i))
      for (let n = 0; n < rows * 7; n++) if (!inMonth.has(n)) {
        const i = n % 7
        const j = Math.floor(n / 7)
        path(ctx, [project(c, i, j), project(c, i + 1, j + 1)], false); ctx.stroke()
        path(ctx, [project(c, i + 1, j), project(c, i, j + 1)], false); ctx.stroke()
      }
      ctx.textBaseline = 'alphabetic'
      if (s.cam.pitch > 0.25) {
        ctx.fillStyle = ink.faint
        ctx.textAlign = 'center'
        days.forEach((d, i) => groundText(ctx, c, dpr, d, i + 0.5, rows + 0.5, 0.3))
        ctx.textAlign = 'left'
        for (const p of plots) {
          ctx.fillStyle = p.key === now ? ink.accentText : ink.ink
          if (!p.total || s.cam.pitch > 0.45) groundText(ctx, c, dpr, String(p.j * 7 + p.i + 1 - plots[0].i), p.i + 0.05, p.j + 0.98, p.total ? 0.17 : 0.3)
        }
      }

      // Towers, far to near
      const order = [...plots].sort((a, b) => depth(c, a.i, a.j) - depth(c, b.i, b.j))
      for (const p of order) {
        const [ax, ay, bx, by] = [p.i + INSET, p.j + INSET, p.i + 1 - INSET, p.j + 1 - INSET]
        const isNow = p.key === now
        const isHover = p.key === hover
        if (isHover) {
          path(ctx, [project(c, p.i, p.j), project(c, p.i + 1, p.j), project(c, p.i + 1, p.j + 1), project(c, p.i, p.j + 1)])
          ctx.strokeStyle = ink.accent
          ctx.lineWidth = 2
          ctx.stroke()
        }
        const up = s.rise.get(p.key) ?? 0
        const k = p.total ? up / p.total : 0
        let z = 0
        for (const f of p.floors) {
          const top = z + f.h * k
          const hot = isNow || isHover
          box(ctx, c, ax, ay, z, bx, by, top, f.done
            ? { top: ink.ink, left: ink.ink, right: ink.ink, stroke: hot ? ink.accent : ink.onInk, line: 0.9 }
            : hot
              ? { top: ink.accent, left: ink.accent, right: ink.accentSide, stroke: ink.ink }
              : { top: ink.paper, left: ink.side, right: ink.shade, stroke: ink.ink })
          ctx.lineWidth = 0.6
          ctx.globalAlpha = 0.45
          ctx.strokeStyle = f.done ? ink.onInk : ink.ink
          for (let l = z + HALF_HOUR * k; l < top - 0.01; l += HALF_HOUR * Math.max(k, 0.05)) band(ctx, c, ax, ay, bx, by, l)
          ctx.globalAlpha = 1
          z = top
        }
        if (isNow && p.total && s.cam.pitch < 1.3) {
          const top = Math.max(up, 0.3)
          crane(ctx, c, { x: ax - 0.08, y: ay - 0.08, h: Math.max(top + 0.8, (tall + 0.2) * k), jib: 1.7, turn: Math.PI / 4, reach: 0.58, hook: top + 0.12 }, ink.accent, 0.22)
        }
      }

      // Callouts: the hovered day, otherwise today and the busiest day
      const labels: { p: Plot; text: string }[] = []
      const name = (p: Plot) => fmt(p.key, { weekday: 'short', day: 'numeric' })
      const hovered = plots.find((p) => p.key === hover)
      if (hovered) labels.push({ p: hovered, text: `${name(hovered)}  ${hovered.mins ? fmtDur(hovered.mins) : 'free'}` })
      else if (!busy) {
        const nowPlot = plots.find((p) => p.key === now)
        if (nowPlot) labels.push({ p: nowPlot, text: `Today  ${nowPlot.mins ? fmtDur(nowPlot.mins) : 'free'}` })
        if (busiest && busiest.key !== now) labels.push({ p: busiest, text: `Busiest  ${fmtDur(busiest.mins)}` })
      }
      ctx.font = `500 10.5px ${MONO}`
      ctx.textAlign = 'left'
      ctx.textBaseline = 'middle'
      const roof = Math.min(...plots.map((p) => project(c, p.i + 0.5, p.j + 0.5, p.total + (p.key === now ? tall + 0.4 - p.total : 0))[1]))
      // Right to left, stepping up, so no leader line crosses a label.
      labels.sort((a, b) => project(c, b.p.i, b.p.j)[0] - project(c, a.p.i, a.p.j)[0])
      let edge = 1e9
      let level = 0
      for (const { p, text } of labels) {
        const [px, py] = project(c, p.i + 0.5, p.j + 0.5, s.rise.get(p.key) ?? 0)
        const tw = ctx.measureText(text).width + 24
        const dir = px + tw > w - 8 ? -1 : 1
        const bx = Math.min(Math.max(dir > 0 ? px : px - tw, 26), w - tw - 26)
        level = bx + tw > edge - 10 ? level + 1 : 0
        edge = bx
        const ly = Math.max(roof - 26, 26 + (labels.length - 1) * 28) - level * 28
        ctx.strokeStyle = ink.ink
        ctx.lineWidth = 1
        path(ctx, [[px, py], [px, ly]], false)
        ctx.stroke()
        ctx.fillStyle = ink.ink
        ctx.fillRect(px - 2.5, py - 2.5, 5, 5)
        ctx.fillStyle = ink.paper
        ctx.fillRect(bx, ly - 11, tw, 22)
        ctx.strokeRect(bx, ly - 11, tw, 22)
        ctx.fillStyle = ink.accent
        ctx.fillRect(bx + 7, ly - 3.5, 7, 7)
        ctx.fillStyle = ink.ink
        ctx.fillText(text, bx + 19, ly + 1)
      }
      if (busy) kick()
    }
    const kick = () => { s.frame ||= requestAnimationFrame(draw) }
    s.draw = kick
    kick()
    document.fonts?.ready.then(kick)
    const ro = new ResizeObserver(kick)
    ro.observe(cv)
    const recolour = () => requestAnimationFrame(() => { ink = readInk(); kick() })
    const mq = matchMedia('(prefers-color-scheme: dark)')
    mq.addEventListener('change', recolour)
    return () => { ro.disconnect(); mq.removeEventListener('change', recolour); cancelAnimationFrame(s.frame); s.frame = 0 }
  }, [plots, rows, days, hover, theme, accent])

  const hit = (e: React.PointerEvent): Key | null => {
    const c = st.current.last
    const r = ref.current!.getBoundingClientRect()
    const [mx, my] = [e.clientX - r.left, e.clientY - r.top]
    const near = [...plots].sort((a, b) => depth(c, b.i, b.j) - depth(c, a.i, a.j))
    for (const p of near) {
      if (!p.total) continue
      // A tower's outline is close to its bounding box at these angles.
      const pts = [0, p.total].flatMap((z) => [[INSET, INSET], [1 - INSET, INSET], [1 - INSET, 1 - INSET], [INSET, 1 - INSET]].map(([a, b]) => project(c, p.i + a, p.j + b, z)))
      const xs = pts.map((q) => q[0])
      const ys = pts.map((q) => q[1])
      if (mx >= Math.min(...xs) && mx <= Math.max(...xs) && my >= Math.min(...ys) && my <= Math.max(...ys)) return p.key
    }
    if (c.pitch < 0.3) return null
    const [gx, gy] = unproject(c, mx, my)
    return plots.find((p) => p.i === Math.floor(gx) && p.j === Math.floor(gy))?.key ?? null
  }

  const pick = (v: keyof typeof VIEWS) => { st.current.goal = { ...VIEWS[v] }; setView(v); st.current.draw() }
  const planned = plots.reduce((s, p) => s + p.mins, 0)

  return (
    <div className="model crop">
      <canvas
        ref={ref}
        role="img"
        aria-label={`Model of ${fmt(date, { month: 'long' })}: ${fmtDur(planned)} planned over ${plots.filter((p) => p.mins).length} days. The calendar grid has the same information.`}
        style={{ cursor: hover ? 'pointer' : 'grab' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          st.current.drag = { x: e.clientX, y: e.clientY, ...st.current.goal, moved: false }
        }}
        onPointerMove={(e) => {
          const d = st.current.drag
          if (!d) { const k = hit(e); if (k !== hover) useUI.setState({ hover: k }); return }
          const [dx, dy] = [e.clientX - d.x, e.clientY - d.y]
          if (!d.moved && Math.hypot(dx, dy) < 5) return
          if (!d.moved) { d.moved = true; setView(null); useUI.setState({ hover: null }) }
          st.current.goal = {
            yaw: Math.min(1.35, Math.max(-1.35, d.yaw - dx * 0.007)),
            pitch: Math.min(Math.PI / 2, Math.max(0.09, d.pitch + dy * 0.006)),
          }
          st.current.draw()
        }}
        onPointerUp={(e) => {
          const d = st.current.drag
          st.current.drag = null
          if (d && !d.moved) { const k = hit(e); if (k) go('day', k) }
        }}
        onPointerCancel={() => { st.current.drag = null }}
        onPointerLeave={() => useUI.setState({ hover: null })}
      />
      <div className="model-views" role="group" aria-label="Model angle">
        {(Object.keys(VIEWS) as (keyof typeof VIEWS)[]).map((v) => (
          <button key={v} aria-pressed={view === v} onClick={() => pick(v)}>{v}</button>
        ))}
      </div>
      {planned === 0 && !sharedToken && (
        <div className="empty">
          <p>An empty site. Plan something and its day starts to rise.</p>
          <button className="btn solid" onClick={() => useUI.setState({ command: true })}>Add a task</button>
        </div>
      )}
      <p className="model-scale">1 floor = 30 min<span> · drag to turn</span></p>
    </div>
  )
}
