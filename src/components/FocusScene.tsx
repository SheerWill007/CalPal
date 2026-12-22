import { useEffect, useRef } from 'react'
import { band, box, calm, crane, fitCanvas, ISO, MONO, path, project, readInk, type Cam } from '../lib/iso'
import { useStore } from '../lib/store'

const MAX = 60
const FLOOR = 0.1
const B = 1.1 // half the tower's width

interface Props { minutes: number; built: number; running: boolean; done: number; locked: boolean; onChange: (m: number) => void }

/** One floor per minute. The crane lowers each slab over its sixty seconds. */
export function FocusScene({ minutes, built, running, done, locked, onChange }: Props) {
  const { theme, accent } = useStore((s) => s.settings)
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ minutes, built, running, done })
  live.current = { minutes, built, running, done }
  const geo = useRef({ base: 0, perMin: 1, plan: minutes, fit: Math.max(minutes, 25) })
  const kick = useRef(() => {})
  const drag = useRef(false)

  useEffect(() => {
    const cv = ref.current!
    let frame = 0
    let ink = readInk()
    let turn = 0.35

    const draw = () => {
      frame = 0
      const g = geo.current
      const { minutes, built, running, done } = live.current
      const d = minutes - g.plan
      g.plan = Math.abs(d) < 0.02 || calm() ? minutes : g.plan + d * 0.2
      const fit = Math.max(minutes, 25)
      const fd = fit - g.fit
      // Hold the zoom while dragging so the handle stays under the pointer.
      if (!drag.current) g.fit = Math.abs(fd) < 0.05 || calm() ? fit : g.fit + fd * 0.12
      const moving = g.plan !== minutes || (!drag.current && g.fit !== fit)
      const { ctx, w, h } = fitCanvas(cv)
      if (!w || !h) return

      const c: Cam = { ...ISO, scale: Math.min((h - 70) / (1.95 + (g.fit * FLOOR + 1.65) * 0.816), (w - 60) / 7), ox: 0, oy: 0 }
      c.ox = w / 2 - c.scale * 0.2
      c.oy = h - 34 - c.scale * 1.95
      const S = (x: number, y: number, z = 0) => project(c, x, y, z)
      const top = g.plan * FLOOR
      g.base = S(0, 0, 0)[1]
      g.perMin = FLOOR * Math.cos(c.pitch) * c.scale

      // Ground
      box(ctx, c, -2.3, -2.3, -0.12, 2.3, 2.3, 0, { top: ink.paper, left: ink.side, right: ink.shade, stroke: ink.ink })
      ctx.strokeStyle = ink.line
      ctx.lineWidth = 1
      for (let i = -2; i <= 2; i++) {
        path(ctx, [S(i, -2.3), S(i, 2.3)], false); ctx.stroke()
        path(ctx, [S(-2.3, i), S(2.3, i)], false); ctx.stroke()
      }

      // Outline of what is still to build
      const ghost = () => {
        ctx.setLineDash([3, 4])
        ctx.strokeStyle = ink.faint
        ctx.lineWidth = 1
        const corners: [number, number][] = [[-B, -B], [B, -B], [B, B], [-B, B]]
        corners.forEach(([x, y]) => { path(ctx, [S(x, y, 0), S(x, y, top)], false); ctx.stroke() })
        path(ctx, corners.map(([x, y]) => S(x, y, top))); ctx.stroke()
        ctx.setLineDash([])
      }
      ghost()

      // Finished floors
      const whole = Math.min(Math.floor(built + 1e-6), minutes)
      for (let i = 0; i < whole; i++) {
        const last = i === whole - 1
        box(ctx, c, -B, -B, i * FLOOR, B, B, (i + 1) * FLOOR, {
          top: last ? ink.accent : ink.paper, left: last ? ink.accent : ink.side, right: last ? ink.accentSide : ink.shade, stroke: ink.ink, line: 0.8,
        })
      }
      if (whole >= 5) {
        ctx.lineWidth = 1.8
        ctx.strokeStyle = ink.ink
        for (let i = 5; i <= whole; i += 5) band(ctx, c, -B, -B, B, B, i * FLOOR)
      }

      // The slab on the hook
      const f = built - Math.floor(built + 1e-6)
      const cz = top + 1.15
      const active = built < minutes && (running || built > 0)
      const eased = 1 - (1 - Math.max(f, 0)) ** 1.6
      const land = whole * FLOOR
      const slab = active ? cz - 0.5 - (cz - 0.5 - land) * eased : cz - 0.55
      const goal = active ? Math.PI / 4 : 0.35
      if (Math.abs(goal - turn) > 0.003 && !calm()) turn += (goal - turn) * 0.05
      else turn = goal
      if (active) box(ctx, c, -B, -B, slab, B, B, slab + FLOOR, { top: ink.accent, left: ink.accent, right: ink.accentSide, stroke: ink.ink, line: 0.8 })
      const mast = { x: -1.75, y: -1.75 }
      const reach = Math.hypot(mast.x, mast.y)
      const hook = crane(ctx, c, { ...mast, h: cz, jib: 3.7, back: 0.2, turn, reach, hook: active ? slab + FLOOR + 0.28 : slab }, ink.ink, 0.3)
      if (!active) { ctx.fillStyle = ink.ink; ctx.fillRect(S(...hook)[0] - 4, S(...hook)[1], 8, 9) }
      if (active) {
        ctx.lineWidth = 0.8
        for (const [x, y] of [[-B, -B], [B, -B], [B, B], [-B, B]]) { path(ctx, [project(c, ...hook), S(x * 0.8, y * 0.8, slab + FLOOR)], false); ctx.stroke() }
      }

      // One small block per session finished today
      for (let n = 0; n < Math.min(done, 8); n++) {
        const x = -2.05 + n * 0.52
        const y = 1.7
        box(ctx, c, x, y, 0, x + 0.3, y + 0.3, 0.3, { top: ink.ink, left: ink.ink, right: ink.ink, stroke: ink.onInk, line: 0.8 })
      }

      // Dimension line, which is also the handle
      const [bx, by] = S(B, B, 0)
      const dx = Math.min(bx + c.scale * 2.2, w - 74)
      const ty = by - top * Math.cos(c.pitch) * c.scale
      ctx.strokeStyle = ink.faint
      ctx.lineWidth = 1
      path(ctx, [[bx + 6, by], [dx + 6, by]], false); ctx.stroke()
      path(ctx, [[bx + 6, ty], [dx + 6, ty]], false); ctx.stroke()
      ctx.strokeStyle = ink.ink
      path(ctx, [[dx, by], [dx, ty]], false); ctx.stroke()
      for (const y of [by, ty]) { path(ctx, [[dx - 4, y + 4], [dx + 4, y - 4]], false); ctx.stroke() }
      if (!locked) {
        ctx.fillStyle = ink.accent
        ctx.fillRect(dx - 6, ty - 6, 12, 12)
        ctx.strokeRect(dx - 6, ty - 6, 12, 12)
      }
      ctx.font = `500 11px ${MONO}`
      ctx.fillStyle = ink.ink
      ctx.textBaseline = 'middle'
      ctx.fillText(`${Math.round(g.plan)} min`, dx + 12, (by + ty) / 2)
      if (whole > 0) {
        const wy = by - whole * g.perMin
        ctx.fillStyle = ink.accentText
        path(ctx, [[dx - 8, wy], [dx + 4, wy]], false); ctx.stroke()
        if (Math.abs(wy - (by + ty) / 2) > 14) ctx.fillText(`${whole}`, dx + 12, wy)
      }
      if (moving || turn !== goal) go()
    }
    const go = () => { frame ||= requestAnimationFrame(draw) }
    kick.current = go
    go()
    document.fonts?.ready.then(go)
    const ro = new ResizeObserver(go)
    ro.observe(cv)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const recolour = () => requestAnimationFrame(() => { ink = readInk(); go() })
    mq.addEventListener('change', recolour)
    return () => { ro.disconnect(); mq.removeEventListener('change', recolour); cancelAnimationFrame(frame) }
  }, [theme, accent, locked])
  useEffect(() => kick.current())

  const fromPointer = (e: React.MouseEvent) => {
    const r = ref.current!.getBoundingClientRect()
    const { base, perMin } = geo.current
    onChange(Math.min(MAX, Math.max(5, Math.round((base - (e.clientY - r.top)) / perMin / 5) * 5)))
  }
  return (
    <canvas
      ref={ref}
      className="scene"
      role="slider"
      tabIndex={locked ? -1 : 0}
      aria-label="Length in minutes"
      aria-valuemin={5}
      aria-valuemax={MAX}
      aria-valuenow={minutes}
      aria-valuetext={`${minutes} minutes`}
      aria-disabled={locked}
      style={{ cursor: locked ? 'default' : 'ns-resize', touchAction: 'pan-y' }}
      onPointerDown={(e) => { if (locked || e.pointerType === 'touch') return; drag.current = true; e.currentTarget.setPointerCapture(e.pointerId); fromPointer(e) }}
      onPointerMove={(e) => { if (drag.current) fromPointer(e) }}
      onClick={(e) => { if (!locked && (e.nativeEvent as PointerEvent).pointerType === 'touch') fromPointer(e) }}
      onPointerUp={() => { drag.current = false; kick.current() }}
      onPointerCancel={() => { drag.current = false }}
      onKeyDown={(e) => {
        const step = { ArrowUp: 5, ArrowRight: 5, ArrowDown: -5, ArrowLeft: -5 }[e.key]
        if (!step || locked) return
        e.preventDefault()
        e.stopPropagation()
        onChange(Math.min(MAX, Math.max(5, minutes + step)))
      }}
    />
  )
}
