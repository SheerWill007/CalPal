import type { Key } from '../lib/date'
import { HUE } from '../lib/palette'
import type { Hatch } from '../lib/types'
import { block, chance, clamp, type Ctx, follow, ISO, line, mix, type P2, settle, shape } from './iso'
import { Crane, glass, type Lot, onGround, tag } from './parts'
import { Sheet } from './sheet'

export interface DayLot { key: Key; i: number; j: number; label: string; note: string; storeys: { hue: Hatch | 'none'; h: number; done: boolean }[] }
export type Angle = 'Top' | 'Model' | 'Front'
export interface MonthProps {
  lots: DayLot[]
  rows: number
  weekdays: string[]
  today: Key
  chosen: Key | null
}
export const ANGLES: Record<Angle, { yaw: number; pitch: number }> = { Top: { yaw: 0, pitch: Math.PI / 2 }, Model: ISO, Front: { yaw: 0, pitch: 0.12 } }
const R = 0.34

/** The month as a site model: a plot for every day, a storey for every task, taller for longer. */
export class MonthSheet extends Sheet<MonthProps> {
  private goal = { ...ISO }
  private rise = new Map<Key, number>()
  private since = 0
  private month = ''
  private crane = new Crane(-0.34, -0.34, 1.5, Math.PI / 4, 1.4)
  private hover: Key | null = null
  private fitted = false

  constructor(cv: HTMLCanvasElement, p: MonthProps) { super(cv, p); this.v.turn(ISO.yaw - 0.55, 1.25) }
  set(p: MonthProps) {
    const m = p.lots[0]?.key.slice(0, 7) ?? ''
    if (m !== this.month) { this.month = m; this.rise.clear(); this.since = 0 }
    super.set(p)
  }
  aim(to: { yaw: number; pitch: number }) { this.goal = { yaw: clamp(to.yaw, -1.4, 1.4), pitch: clamp(to.pitch, 0.12, Math.PI / 2) }; this.wake(4) }
  get angle() { return this.goal }

  protected draw(ctx: Ctx, dt: number) {
    const { p, w, h, look, v } = this
    this.since += dt
    let busy = false
    for (const k of ['yaw', 'pitch'] as const) if (Math.abs(this.goal[k] - v[k]) > 0.0015) busy = true
    v.turn(follow(v.yaw, this.goal.yaw, dt, 6), follow(v.pitch, this.goal.pitch, dt, 6))
    const full = (d: DayLot) => d.storeys.reduce((n, s) => n + s.h, 0)
    for (const d of p.lots) {
      const now = this.rise.get(d.key) ?? 0
      const goal = full(d)
      if (Math.abs(goal - now) < 0.003) { this.rise.set(d.key, goal); continue }
      busy = true
      if (this.since > 0.2 + (d.i + d.j) * 0.05) this.rise.set(d.key, follow(now, goal, dt, 6.500))
    }

    // Everything stays in frame at any angle
    const [ox, oy, s] = [v.ox, v.oy, v.scale]
    v.ox = v.oy = 0
    v.scale = 1
    const pts: P2[] = [[-0.1, -0.1], [7.1, -0.1], [7.1, p.rows + 0.6], [-0.1, p.rows + 0.6]].map(([x, y]) => v.at(x, y, -0.1))
    for (const d of p.lots) pts.push(v.at(d.i + 0.5, d.j + 0.5, full(d) + (d.key === p.today ? 1.75 : 0.25)))
    const xs = pts.map((q) => q[0])
    const ys = pts.map((q) => q[1])
    const [l, r, t, b] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)]
    const scale = Math.min((w - 44) / (r - l), (h - 66) / (b - t))
    const k = this.fitted ? 9 : 1e6
    this.fitted = true
    v.scale = follow(s, scale, dt, k)
    v.ox = follow(ox, w / 2 - ((l + r) / 2) * scale, dt, k)
    v.oy = follow(oy, h / 2 + 8 - ((t + b) / 2) * scale, dt, k)

    // The site, its grid and the weekdays along the edge
    block(ctx, v, -0.12, -0.12, -0.12, 7.12, p.rows + 0.12, 0, look.plate)
    ctx.beginPath()
    for (let i = 0; i <= 7; i++) { ctx.moveTo(...v.at(i, 0)); ctx.lineTo(...v.at(i, p.rows)) }
    for (let j = 0; j <= p.rows; j++) { ctx.moveTo(...v.at(0, j)); ctx.lineTo(...v.at(7, j)) }
    ctx.strokeStyle = look.line
    ctx.lineWidth = 1
    ctx.stroke()
    const flat = v.pitch > 0.35
    if (flat) p.weekdays.forEach((d, i) => onGround(ctx, v, d, i + 0.5, p.rows + 0.38, 0.25, look.soft))
    for (const d of p.lots) {
      const now = d.key === p.today
      const on = d.key === (this.hover ?? p.chosen)
      if (on || now) shape(ctx, [v.at(d.i, d.j), v.at(d.i + 1, d.j), v.at(d.i + 1, d.j + 1), v.at(d.i, d.j + 1)], on ? mix(look.primary, look.card, look.dark ? 0.72 : 0.86) : null, look.primary, now ? 1.8 : 1.2)
      if (flat) onGround(ctx, v, d.label, d.i + (d.storeys.length ? 0.13 : 0.5), d.j + (d.storeys.length ? 0.9 : 0.5), d.storeys.length ? 0.17 : 0.27, now ? look.primary : look.soft)
    }

    // Shadows first, then towers from the back to the front
    const order = [...p.lots].sort((a, z) => v.near(a.i, a.j) - v.near(z.i, z.j))
    if (v.pitch < 1.4) for (const d of order) { const z = this.rise.get(d.key) ?? 0; if (z > 0.02) shape(ctx, this.shade({ x: d.i + 0.5, y: d.j + 0.5, r: R }, z), look.dark ? 'rgba(2,6,24,.32)' : 'rgba(24,40,92,.07)') }
    for (const d of order) {
      const lot: Lot = { x: d.i + 0.5, y: d.j + 0.5, r: R }
      const grown = full(d) ? (this.rise.get(d.key) ?? 0) / full(d) : 0
      const now = d.key === p.today
      if (now && v.pitch < 1.2) { this.crane = Object.assign(this.crane, { x: d.i + 0.12, y: d.j + 0.12 }); this.crane.mast(ctx, v, look, settle(this.since)) }
      let z = 0
      d.storeys.forEach((st, n) => {
        const up = st.h * grown
        if (up < 0.004) return
        const hue = HUE[st.hue]
        const g = glass(hue, look.dark)
        const paint = st.done
          ? { top: mix(hue, '#ffffff', look.dark ? 0.28 : 0.42), left: g.left, right: g.right, edge: g.edge }
          : { top: look.card, left: mix(hue, look.card, look.dark ? 0.74 : 0.86), right: mix(hue, look.card, look.dark ? 0.62 : 0.74), edge: mix(hue, look.dark ? '#ffffff' : '#0b1436', look.dark ? 0.1 : 0.2) }
        block(ctx, v, lot.x - R, lot.y - R, z, lot.x + R, lot.y + R, z + up, paint, 0.9)
        if (up * v.scale > 7) for (const { a, b: e, right } of v.faces(lot.x - R, lot.y - R, lot.x + R, lot.y + R)) { // floor lines, one per half hour
          const lines = Math.round(st.h / 0.17)
          ctx.beginPath()
          for (let q = 1; q < lines; q++) { ctx.moveTo(...v.at(...a, z + (up * q) / lines)); ctx.lineTo(...v.at(...e, z + (up * q) / lines)) }
          for (let q = 1; q < 4; q++) { const x = a[0] + ((e[0] - a[0]) * q) / 4; const y = a[1] + ((e[1] - a[1]) * q) / 4; ctx.moveTo(...v.at(x, y, z)); ctx.lineTo(...v.at(x, y, z + up)) }
          ctx.strokeStyle = st.done ? g.rib : mix(hue, look.card, 0.62)
          ctx.lineWidth = st.done && chance(n, d.i, d.j) > 0.5 && right ? 0.6 : 0.8
          ctx.stroke()
        }
        z += up
      })
      if (now && v.pitch < 1.2) {
        this.crane.move(dt, Math.max(1.5, full(d) + 1), Math.min(1, this.awake / 2.5))
      }
    }

    if (v.pitch < 1.2 && p.lots.some((x) => x.key === p.today)) this.arm(ctx, settle(this.since * 0.8))
    const d = p.lots.find((x) => x.key === this.hover)
    if (d) {
      const from = v.at(d.i + 0.5, d.j + 0.5, this.rise.get(d.key) ?? 0)
      const flip = from[0] > w - 190
      tag(ctx, from, [from[0] + (flip ? -34 : 34), Math.max(20, from[1] - 34)], d.note, look, { strong: true })
    }
    return busy
  }
  private shade({ x, y, r }: Lot, z: number): P2[] {
    const [dx, dy] = [0.5 * z, -0.2 * z]
    return [this.v.at(x - r, y + r), this.v.at(x + r, y + r), this.v.at(x + r + dx, y + r + dy), this.v.at(x + r + dx, y - r + dy), this.v.at(x - r + dx, y - r + dy), this.v.at(x - r, y - r)]
  }
  /** At this size the crane is a handful of lines. */
  private arm(ctx: Ctx, k: number) {
    const { x, y, h } = this.crane
    const [hx, hy] = this.crane.hook()
    const a = Math.atan2(hy - y, hx - x)
    const at = (r: number, z: number) => this.v.at(x + Math.cos(a) * r * k, y + Math.sin(a) * r * k, z)
    const { look } = this
    const c = look.dark ? look.signal : mix(look.signal, look.deep, 0.4)
    line(ctx, [at(-0.5, h), at(1.35, h)], c, 1.8)
    line(ctx, [at(-0.5, h), at(0, h + 0.3), at(1, h)], look.wire, 0.8)
    line(ctx, [at(0, h), at(0, h + 0.3)], c, 1.5)
    shape(ctx, [at(-0.54, h), at(-0.36, h), at(-0.36, h - 0.16), at(-0.54, h - 0.16)], look.wire)
    line(ctx, [at(0.66, h), at(0.66, h - 0.34)], look.wire, 0.9)
  }

  /** The day under a point of the canvas. */
  day(px: number, py: number): Key | null {
    const { v, p } = this
    for (const d of [...p.lots].sort((a, b) => v.near(b.i, b.j) - v.near(a.i, a.j))) {
      const z = this.rise.get(d.key) ?? 0
      if (!z) continue
      const [x, y] = [d.i + 0.5, d.j + 0.5]
      const pts = [0, z].flatMap((u) => [[-R, -R], [R, -R], [R, R], [-R, R]].map(([a, b]) => v.at(x + a, y + b, u)))
      const xs = pts.map((q) => q[0])
      const ys = pts.map((q) => q[1])
      if (px >= Math.min(...xs) && px <= Math.max(...xs) && py >= Math.min(...ys) && py <= Math.max(...ys)) return d.key
    }
    if (v.pitch < 0.3) return null
    const [gx, gy] = v.ground(px, py)
    return p.lots.find((d) => d.i === Math.floor(gx) && d.j === Math.floor(gy))?.key ?? null
  }
  point(k: Key | null) { if (k !== this.hover) { this.hover = k; this.wake(1) } }
}
