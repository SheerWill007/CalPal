import { useEffect, useRef } from 'react'
import { box, calm, fitCanvas, ISO, path, project, readPaint, type Cam } from '../lib/iso'
import { useStore } from '../lib/store'

const FLOOR = 0.1
const B = 1.1 // half the tower's width

/** A stack that gains one layer a minute. The next layer drifts down over its sixty seconds. */
export function FocusScene({ minutes, built, running }: { minutes: number; built: number; running: boolean }) {
  const theme = useStore((s) => s.settings.theme)
  const ref = useRef<HTMLCanvasElement>(null)
  const live = useRef({ minutes, built, running })
  live.current = { minutes, built, running }
  const kick = useRef(() => {})

  useEffect(() => {
    const cv = ref.current!
    let frame = 0
    let paint = readPaint()
    let plan = live.current.minutes

    const draw = () => {
      frame = 0
      const { minutes, built, running } = live.current
      const d = minutes - plan
      plan = Math.abs(d) < 0.02 || calm() ? minutes : plan + d * 0.14
      const { ctx, w, h } = fitCanvas(cv)
      if (!w || !h) return
      const tall = Math.max(plan, 20) * FLOOR
      const c: Cam = { ...ISO, scale: Math.min((h - 24) / (2.05 + (tall + 0.75) * 0.816), (w - 40) / 4.2), ox: w / 2, oy: 0 }
      c.oy = h - 10 - c.scale * 1.05
      const S = (x: number, y: number, z = 0) => project(c, x, y, z)
      const base = (r: number, color: string) => { path(ctx, [S(-r, -r), S(r, -r), S(r, r), S(-r, r)]); ctx.fillStyle = color; ctx.fill() }
      base(B + 0.2, paint.ground.top)

      // What is still to come, faint until it is built
      const top = plan * FLOOR
      if (built === 0) { ctx.globalAlpha = 0.6; box(ctx, c, -B, -B, 0, B, B, top, { ...paint.plan, stroke: paint.plan.edge, line: 0.8 }); ctx.globalAlpha = 1 }
      ctx.strokeStyle = paint.line
      ctx.lineWidth = 1.2
      const corners: [number, number][] = [[-B, -B], [B, -B], [B, B], [-B, B]]
      for (const [x, y] of corners.filter(([x, y]) => !(x > 0 && y < 0))) { path(ctx, [S(x, y), S(x, y, top)], false); ctx.stroke() }
      path(ctx, corners.map(([x, y]) => S(x, y, top))); ctx.stroke()

      const whole = Math.min(Math.floor(built + 1e-6), minutes)
      for (let i = 0; i < whole; i++) {
        const m = i === whole - 1 ? paint.hot : paint.plan
        box(ctx, c, -B, -B, i * FLOOR, B, B, (i + 1) * FLOOR, { ...m, stroke: m.edge, line: 0.8 })
      }
      if (built < minutes && (running || built > 0)) {
        const f = built - whole
        const from = top + 0.45
        const z = from - (from - whole * FLOOR) * (1 - (1 - Math.max(f, 0)) ** 1.6)
        ctx.globalAlpha = Math.min(1, 0.25 + f * 4)
        box(ctx, c, -B, -B, z, B, B, z + FLOOR, { ...paint.hot, stroke: paint.hot.edge, line: 0.8 })
        ctx.globalAlpha = 1
      }
      if (plan !== minutes) go()
    }
    const go = () => { frame ||= requestAnimationFrame(draw) }
    kick.current = go
    go()
    const ro = new ResizeObserver(go)
    ro.observe(cv)
    const mq = matchMedia('(prefers-color-scheme: dark)')
    const recolour = () => requestAnimationFrame(() => { paint = readPaint(); go() })
    mq.addEventListener('change', recolour)
    return () => { ro.disconnect(); mq.removeEventListener('change', recolour); cancelAnimationFrame(frame) }
  }, [theme])
  useEffect(() => kick.current())

  return <canvas ref={ref} className="scene" aria-hidden />
}
