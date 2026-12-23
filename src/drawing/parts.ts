import { block, chance, clamp, type Ctx, fade, line, mix, type P2, type P3, type Paint, shape, smooth, trace, type View } from './iso'

/** The colours of a drawing, taken from the page so both themes match. */
export interface Look {
  dark: boolean
  ink: string; soft: string; line: string; card: string
  wire: string; ghost: string; grid: string; signal: string; deep: string; primary: string
  plate: Paint; slab: Paint
}
export function readLook(): Look {
  const root = document.documentElement
  const s = getComputedStyle(root)
  const v = (n: string) => s.getPropertyValue(`--${n}`).trim()
  const p = (n: string): Paint => ({ top: v(n), left: v(`${n}-left`), right: v(`${n}-right`), edge: v(`${n}-edge`) })
  return {
    dark: root.dataset.theme === 'dark', ink: v('ink'), soft: v('soft'), line: v('hair'), card: v('card'),
    wire: v('wire'), ghost: v('ghost'), grid: v('grid'), signal: v('signal'), deep: v('signal-deep'), primary: v('primary'), plate: p('plate'), slab: p('slab'),
  }
}
export const SANS = "'Archivo Variable', system-ui, sans-serif"
export const MONO = "'Martian Mono Variable', ui-monospace, monospace"

interface Glass { left: string; right: string; rib: string; edge: string; light: string; shade: string }
const glasses = new Map<string, Glass>()
/** Glazing in a colour: a lit face, a shaded face, and the lines between panels. */
export function glass(hue: string, dark: boolean): Glass {
  const key = hue + dark
  let g = glasses.get(key)
  if (!g) {
    g = dark
      ? { left: mix(hue, '#ffffff', 0.1), right: mix(hue, '#050a20', 0.3), rib: 'rgba(255,255,255,.3)', edge: mix(hue, '#050a20', 0.66), light: 'rgba(255,255,255,.2)', shade: 'rgba(5,10,32,.18)' }
      : { left: mix(hue, '#ffffff', 0.14), right: mix(hue, '#0b1436', 0.24), rib: 'rgba(255,255,255,.5)', edge: mix(hue, '#0b1436', 0.6), light: 'rgba(255,255,255,.24)', shade: 'rgba(11,20,54,.1)' }
    glasses.set(key, g)
  }
  return g
}

/** Where a building stands: a square around a middle point. */
export interface Lot { x: number; y: number; r: number }
const corners = ({ x, y, r }: Lot): P2[] => [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]

interface StoreyOptions {
  /** how much of the façade is in, 0 to 1 */
  glaze?: number
  /** panels along each side */
  bays?: number
  seed?: number
  width?: number
  /** how many windows have their lights on, 0 to 1 */
  lamps?: number
  /** too small for a slab: just a line between storeys */
  plain?: boolean
}
/** One storey: a slab, the frame that carries it, and a glazed façade in front. */
export function storey(ctx: Ctx, v: View, lot: Lot, z: number, h: number, hue: string, look: Look, { glaze = 1, bays = 5, seed = 0, width = 1, lamps = 0, plain = false }: StoreyOptions = {}) {
  const { x, y, r } = lot
  const g = glass(hue, look.dark)
  const thick = Math.min(0.1, h * 0.2)
  const over = r * 0.045
  if (!plain) block(ctx, v, x - r - over, y - r - over, z, x + r + over, y + r + over, z + thick, look.slab, width * 0.9)
  const [z0, z1] = [plain ? z : z + thick, z + h]
  if (glaze < 1) frame(ctx, v, lot, z0, z1, look, width)
  if (glaze <= 0) return

  const tall = (z1 - z0) * v.cp * v.scale
  const faces = v.faces(x - r, y - r, x + r, y + r)
  faces.forEach(({ a, b, right }, f) => {
    const on = (t: number, up: number) => v.at(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, up)
    // Panels go in from one end of the building to the other.
    const part = clamp(glaze * 2 - (right ? 1 : 0))
    if (part <= 0) return
    const wide = Math.hypot(on(1, 0)[0] - on(0, 0)[0], on(1, 0)[1] - on(0, 0)[1]) / bays
    const base = right ? g.right : g.left
    if (part === 1) shape(ctx, [on(0, z0), on(1, z0), on(1, z1), on(0, z1)], base)
    const detail = tall > 7 && wide > 5
    if (detail || lamps > 0 || part < 1) for (let i = 0; i < bays; i++) {
      const p = clamp(part * bays - i)
      if (p <= 0) break
      const quad: P2[] = [on(i / bays, z0), on((i + 1) / bays, z0), on((i + 1) / bays, z0 + (z1 - z0) * p), on(i / bays, z0 + (z1 - z0) * p)]
      if (part < 1) shape(ctx, quad, base)
      const c = chance(i + 1, seed + 1, f + 1)
      if (detail && c > 0.7) shape(ctx, quad, g.light)
      else if (detail && c < 0.16) shape(ctx, quad, g.shade)
      if (lamps > 0 && chance(i + 9, seed + 3, f + 5) < lamps * 0.62) shape(ctx, quad, right ? 'rgba(255,205,92,.8)' : 'rgba(255,224,140,.9)')
    }
    if (wide > 3.2) { // the mullions
      ctx.beginPath()
      for (let i = 1; i < bays; i++) { if (i / bays > part) break; ctx.moveTo(...on(i / bays, z0)); ctx.lineTo(...on(i / bays, z1)) }
      ctx.strokeStyle = g.rib
      ctx.lineWidth = Math.min(1, wide / 9) * width
      ctx.stroke()
    }
    if (plain) line(ctx, [on(0, z0), on(1, z0)], width === 1 ? '#ffffff' : g.rib, width)
    else if (part === 1) shape(ctx, [on(0, z0), on(1, z0), on(1, z1), on(0, z1)], null, g.edge, width)
  })
}

/** Columns and a core, as they stand before the façade goes on. */
export function frame(ctx: Ctx, v: View, { x, y, r }: Lot, z0: number, z1: number, look: Look, width = 1) {
  const core = r * 0.36
  block(ctx, v, x - core, y - core, z0, x + core, y + core, z1, look.slab, width * 0.8)
  const at = [-0.94, -0.32, 0.32, 0.94]
  const posts: P2[] = at.flatMap((i) => at.map((j): P2 => [i, j])).filter(([i, j]) => Math.abs(i) > 0.9 || Math.abs(j) > 0.9)
  posts.sort((p, q) => v.near(...p) - v.near(...q))
  const w = Math.max(1.4, r * 0.075 * v.scale)
  for (const [i, j] of posts) {
    line(ctx, [v.at(x + i * r, y + j * r, z0), v.at(x + i * r, y + j * r, z1)], look.slab.edge, w + 1.2 * width)
    line(ctx, [v.at(x + i * r, y + j * r, z0), v.at(x + i * r, y + j * r, z1)], look.slab.left, w)
  }
}

/** A storey still to come: dashed, with a hint of its colour. */
export function ghost(ctx: Ctx, v: View, lot: Lot, z: number, h: number, hue: string, look: Look, strong = false) {
  const { x, y, r } = lot
  const ring = corners(lot)
  for (const { a, b, right } of v.faces(x - r, y - r, x + r, y + r)) shape(ctx, [v.at(...a, z), v.at(...b, z), v.at(...b, z + h), v.at(...a, z + h)], fade(hue, (strong ? 0.26 : 0.1) * (right ? 1.4 : 1)))
  shape(ctx, ring.map((p) => v.at(...p, z + h)), fade(hue, strong ? 0.18 : 0.06))
  ctx.setLineDash([4, 4])
  const c = strong ? hue : mix(hue, look.ghost, 0.55)
  const far = ring.reduce((m, p) => (v.near(...p) < v.near(...m) ? p : m))
  for (const p of ring) if (p !== far) line(ctx, [v.at(...p, z), v.at(...p, z + h)], c, strong ? 1.4 : 1)
  shape(ctx, ring.map((p) => v.at(...p, z + h)), null, c, strong ? 1.4 : 1)
  ctx.setLineDash([])
}

/** The roof: a last slab, a plant room and a parapet. */
export function roof(ctx: Ctx, v: View, { x, y, r }: Lot, z: number, look: Look, k = 1, width = 1) {
  const o = r * 0.045
  block(ctx, v, x - r - o, y - r - o, z, x + r + o, y + r + o, z + 0.1 * k, look.slab, width * 0.9)
  if (k < 0.5) return
  const u = (k - 0.5) * 2
  block(ctx, v, x - r * 0.42, y - r * 0.5, z + 0.1, x + r * 0.34, y + r * 0.1, z + 0.1 + r * 0.26 * u, look.slab, width * 0.8)
}

/** Light sliding over the finished façade. */
export function sheen(ctx: Ctx, v: View, { x, y, r }: Lot, z: number, look: Look) {
  const face = v.faces(x - r, y - r, x + r, y + r).find((f) => !f.right)
  if (!face || z <= 0) return
  const [a, b, c, d] = [v.at(...face.a, 0), v.at(...face.b, 0), v.at(...face.b, z), v.at(...face.a, z)]
  const g = ctx.createLinearGradient(d[0], d[1], b[0], b[1])
  const w = look.dark ? 0.16 : 0.24
  for (const [t, o] of [[0, 0], [0.2, 0], [0.38, w], [0.52, w * 0.3], [0.62, 0], [1, 0]]) g.addColorStop(t, `rgba(255,255,255,${o})`)
  shape(ctx, [a, b, c, d], g)
}

/** The shadow a block throws on the ground. */
export function shadow(ctx: Ctx, v: View, lot: Lot, h: number, look: Look) {
  if (h <= 0) return
  const [dx, dy] = [0.52 * h, -0.2 * h]
  const pts = corners(lot).flatMap(([x, y]): P2[] => [v.at(x, y), v.at(x + dx, y + dy)])
  shape(ctx, hull(pts), look.dark ? 'rgba(2,6,24,.38)' : 'rgba(24,40,92,.09)')
}
function hull(p: P2[]) {
  const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1])
  const half = (q: P2[]) => { const o: P2[] = []; for (const c of q) { while (o.length > 1 && (o[o.length - 1][0] - o[o.length - 2][0]) * (c[1] - o[o.length - 2][1]) - (o[o.length - 1][1] - o[o.length - 2][1]) * (c[0] - o[o.length - 2][0]) <= 0) o.pop(); o.push(c) } o.pop(); return o }
  return [...half(s), ...half(s.reverse())]
}

/** Prepared ground with a setting-out grid. `k` draws the lines in. */
export function plate(ctx: Ctx, v: View, x0: number, y0: number, x1: number, y1: number, look: Look, k = 1, step = 0.65) {
  block(ctx, v, x0, y0, -0.12, x1, y1, 0, look.plate)
  ctx.beginPath()
  const e = smooth(k)
  for (let x = x0 + step; x < x1 - 0.01; x += step) { ctx.moveTo(...v.at(x, y0)); ctx.lineTo(...v.at(x, y0 + (y1 - y0) * e)) }
  for (let y = y0 + step; y < y1 - 0.01; y += step) { ctx.moveTo(...v.at(x0, y)); ctx.lineTo(...v.at(x0 + (x1 - x0) * e, y)) }
  ctx.strokeStyle = look.grid
  ctx.lineWidth = 1
  ctx.stroke()
}

/** Slabs waiting on the ground, one for each storey still to build. */
export function stack(ctx: Ctx, v: View, lot: Lot, hues: string[], look: Look) {
  hues.slice(0, 6).forEach((hue, i) => {
    const z = i * 0.13
    const g = glass(hue, look.dark)
    block(ctx, v, lot.x - lot.r, lot.y - lot.r, z, lot.x + lot.r, lot.y + lot.r, z + 0.09, { top: look.slab.top, left: g.left, right: g.right, edge: g.edge }, 0.9)
  })
}

/** The construction lift, running up and down beside the façade. */
export function hoist(ctx: Ctx, v: View, x: number, y: number, h: number, cab: number, look: Look) {
  if (h <= 0.2) return
  const w = 0.11
  const c = look.dark ? look.signal : look.deep
  for (const d of [-w, w]) line(ctx, [v.at(x + d, y), v.at(x + d, y, h)], c, 1)
  ctx.beginPath()
  const n = Math.max(2, Math.round(h / 0.24))
  for (let i = 0; i <= n; i++) { const p = v.at(x + (i % 2 ? w : -w), y, (h * i) / n); if (i) ctx.lineTo(...p); else ctx.moveTo(...p) }
  ctx.lineWidth = 0.8
  ctx.stroke()
  const z = clamp(cab) * Math.max(0, h - 0.42)
  block(ctx, v, x - 0.2, y + 0.02, z, x + 0.2, y + 0.3, z + 0.38, { top: mix(look.signal, '#ffffff', 0.4), left: look.signal, right: mix(look.signal, '#7a4a00', 0.24), edge: look.dark ? '#5b3d00' : '#7a5200' })
}

// ── Crane ──

export const SLING = 0.5
interface Pose { /** where the arm points */ a: number; /** how far out the trolley is */ r: number; /** how high the hook hangs */ z: number }
interface Step { to: () => Partial<Pose>; t: number; end?: () => void }
interface Job { from: P3; to: () => P3; h: number; land: () => void }

/** A lattice tower crane that picks things up and sets them down, one after another. */
export class Crane {
  private s: Pose
  private steps: Step[] = []
  private from: Pose | null = null
  private to: Partial<Pose> = {}
  private p = 0
  private t = 0
  private lag = 0
  private jobs = 0
  /** something is hanging on the hook */
  carrying = false
  constructor(readonly x: number, readonly y: number, readonly jib = 6, readonly rest = Math.PI / 4, public h = 4) { this.s = { a: rest, r: jib * 0.5, z: h - 1 } }

  get busy() { return this.steps.length > 0 }
  private aim([x, y]: P3) { return { a: Math.atan2(y - this.y, x - this.x), r: Math.min(this.jib - 0.15, Math.hypot(x - this.x, y - this.y)) } }

  /** Brings a storey from the ground to its place, then calls `land`. */
  deliver({ from, to, h, land }: Job) {
    this.jobs++
    const high = () => this.h - 0.55
    const A = this.aim(from)
    this.steps.push(
      { to: () => ({ ...A, z: high() - 0.4 }), t: 0.42 }, { to: () => ({ z: from[2] + h + SLING }), t: 0.42, end: () => { this.carrying = true } },
      { to: () => ({ z: Math.max(high() - 0.05, to()[2] + h + SLING + 0.25) }), t: 0.72 }, { to: () => this.aim(to()), t: 0.7 },
      { to: () => ({ z: to()[2] + h + SLING }), t: 0.55, end: () => { this.carrying = false; land() } }, { to: () => ({ z: high() - 0.45 }), t: 0.4, end: () => { this.jobs-- } },
    )
  }
  clear() { this.steps = []; this.from = null; this.p = 0; this.jobs = 0; this.carrying = false }

  move(dt: number, tall: number, idle: number) {
    const before = this.h
    this.h += (tall - this.h) * (1 - Math.exp(-dt * 3))
    this.s.z += this.h - before
    this.t += dt * idle
    const was = this.s.a
    const step = this.steps[0]
    if (step) {
      if (!this.from) { this.from = { ...this.s }; this.to = step.to() }
      // With more work waiting, everything moves a little faster.
      this.p = Math.min(1, this.p + (dt * (1 + Math.max(0, this.jobs - 1) * 0.8)) / step.t)
      const k = smooth(this.p)
      for (const key of ['a', 'r', 'z'] as const) { const v = this.to[key]; if (v !== undefined) this.s[key] = this.from[key] + (v - this.from[key]) * k }
      if (this.p === 1) { this.steps.shift(); this.from = null; this.p = 0; step.end?.() }
    } else {
      const ease = 1 - Math.exp(-dt * 1.4)
      this.s.a += (this.rest + Math.sin(this.t * 0.45) * 0.1 - this.s.a) * ease
      this.s.r += (this.jib * (0.52 + Math.sin(this.t * 0.3) * 0.08) - this.s.r) * ease
      this.s.z += (this.h - 1.15 - this.s.z) * ease
    }
    this.lag += ((dt ? (this.s.a - was) / dt : 0) * -0.05 - this.lag) * (1 - Math.exp(-dt * 5))
  }
  /** Sets the hook by hand, for scenes that follow a clock instead of a queue. */
  pose(p: Pose) { this.s = p; this.lag = 0 }

  /** Where the hook hangs. */
  hook(): P3 {
    const a = this.s.a + this.lag
    return [this.x + Math.cos(a) * this.s.r, this.y + Math.sin(a) * this.s.r, this.s.z]
  }

  mast(ctx: Ctx, v: View, look: Look, k = 1) {
    const h = this.h * smooth(k)
    const w = 0.15
    block(ctx, v, this.x - 0.42, this.y - 0.42, 0, this.x + 0.42, this.y + 0.42, 0.14, look.slab)
    const steel = look.dark ? look.signal : mix(look.signal, look.deep, 0.35)
    const thin = look.dark ? fade(look.signal, 0.75) : look.deep
    const n = Math.max(1, Math.round(h / 0.36))
    for (const { a, b } of v.faces(this.x - w, this.y - w, this.x + w, this.y + w)) {
      ctx.beginPath()
      for (let i = 0; i < n; i++) {
        const [z0, z1] = [(h * i) / n, (h * (i + 1)) / n]
        ctx.moveTo(...v.at(...(i % 2 ? b : a), z0)); ctx.lineTo(...v.at(...(i % 2 ? a : b), z1))
        ctx.moveTo(...v.at(...a, z1)); ctx.lineTo(...v.at(...b, z1))
      }
      ctx.strokeStyle = thin
      ctx.lineWidth = 0.8
      ctx.stroke()
      for (const e of [a, b]) line(ctx, [v.at(...e, 0), v.at(...e, h)], steel, 1.7)
    }
  }

  arm(ctx: Ctx, v: View, look: Look, k = 1) {
    if (k <= 0) return
    const h = this.h
    const { a } = this.s
    const [ux, uy] = [Math.cos(a), Math.sin(a)]
    const len = this.jib * smooth(k)
    const at = (r: number, side: number, up: number) => v.at(this.x + ux * r - uy * side, this.y + uy * r + ux * side, h + up)
    const steel = look.dark ? look.signal : mix(look.signal, look.deep, 0.35)
    const thin = look.dark ? fade(look.signal, 0.75) : look.deep
    const s = 0.12
    const deep = 0.32
    const back = 1.75
    ctx.lineJoin = 'round'
    // counter-jib and its weights
    for (const e of [-s, s]) line(ctx, [at(0, e, 0), at(-back, e, 0)], steel, 1.6)
    ctx.beginPath()
    for (let i = 1; i <= 5; i++) { ctx.moveTo(...at((-back * i) / 5, -s, 0)); ctx.lineTo(...at((-back * i) / 5, s, 0)) }
    ctx.strokeStyle = thin
    ctx.lineWidth = 0.8
    ctx.stroke()
    for (const r of [-back + 0.12, -back + 0.36, -back + 0.6]) {
      const q = (up: number): P2[] => [at(r - 0.1, -0.22, up), at(r + 0.1, -0.22, up), at(r + 0.1, 0.22, up), at(r - 0.1, 0.22, up)]
      const [lo, hi] = [q(-0.4), q(0.05)]
      shape(ctx, hull([...lo, ...hi]), look.dark ? '#7f8db8' : '#8d99b8', look.wire, 0.9)
      shape(ctx, hi, look.dark ? '#a9b5da' : '#b9c3da', look.wire, 0.8)
    }
    // jib: two lower chords, one above, laced together
    const n = Math.max(3, Math.round(len / 0.42))
    ctx.beginPath()
    for (let i = 0; i < n; i++) {
      const [r0, r1, m] = [(len * i) / n, (len * (i + 1)) / n, (len * (i + 0.5)) / n]
      const up = deep * (1 - (0.55 * m) / this.jib)
      for (const e of [-s, s]) { ctx.moveTo(...at(r0, e, 0)); ctx.lineTo(...at(m, 0, up)); ctx.lineTo(...at(r1, e, 0)) }
      ctx.moveTo(...at(r1, -s, 0)); ctx.lineTo(...at(r1, s, 0))
    }
    ctx.strokeStyle = thin
    ctx.lineWidth = 0.8
    ctx.stroke()
    for (const e of [-s, s]) line(ctx, [at(0, e, 0), at(len, e, 0)], steel, 1.6)
    line(ctx, [at(len / n / 2, 0, deep), at(len - len / n / 2, 0, deep * 0.47)], steel, 1.6)
    // peak and pendants
    const peak = at(0, 0, 0.98)
    for (const [r, e] of [[-0.14, -s], [-0.14, s], [0.14, -s], [0.14, s]]) line(ctx, [at(r, e, 0), peak], steel, 1.3)
    line(ctx, [peak, at(len * 0.66, 0, deep * 0.62)], look.wire, 0.8)
    line(ctx, [peak, at(-back + 0.1, 0, 0.04)], look.wire, 0.8)
    // cab
    const cab = (r: number, e: number, up: number) => at(0.2 + r, 0.24 + e, up)
    const box: P2[] = [cab(0, 0, -0.34), cab(0.34, 0, -0.34), cab(0.34, 0.26, -0.34), cab(0, 0.26, -0.34)]
    const lid: P2[] = [cab(0, 0, 0.04), cab(0.34, 0, 0.04), cab(0.34, 0.26, 0.04), cab(0, 0.26, 0.04)]
    shape(ctx, hull([...box, ...lid]), look.signal, look.wire, 0.9)
    shape(ctx, [cab(0.34, 0.03, -0.24), cab(0.34, 0.23, -0.24), cab(0.34, 0.23, -0.02), cab(0.34, 0.03, -0.02)], look.dark ? '#cfe0ff' : '#dcebff', look.wire, 0.7)
    shape(ctx, lid, mix(look.signal, '#ffffff', 0.45), look.wire, 0.8)
    if (k < 1) return
    // trolley, rope and hook
    const [hx, hy, hz] = this.hook()
    const r = this.s.r
    shape(ctx, [at(r - 0.13, -s - 0.03, -0.02), at(r + 0.13, -s - 0.03, -0.02), at(r + 0.13, s + 0.03, -0.02), at(r - 0.13, s + 0.03, -0.02)], look.wire)
    for (const d of [-0.05, 0.05]) line(ctx, [at(r + d, 0, -0.03), v.at(hx + ux * d * 0.6, hy + uy * d * 0.6, hz + 0.1)], look.wire, 0.8)
    const [px, py] = v.at(hx, hy, hz)
    const u = Math.max(2.4, v.scale * 0.065)
    ctx.fillStyle = look.signal
    ctx.strokeStyle = look.wire
    ctx.lineWidth = 0.9
    ctx.beginPath()
    ctx.roundRect(px - u, py - u * 2.1, u * 2, u * 2.1, 1.5)
    ctx.fill()
    ctx.stroke()
    ctx.beginPath()
    ctx.arc(px, py + u * 0.8, u * 0.75, -Math.PI / 2, Math.PI * 0.8)
    ctx.lineWidth = 1.2
    ctx.stroke()
  }
  /** The four chains from the hook to a load. */
  slings(ctx: Ctx, v: View, lot: Lot, z: number, look: Look) {
    const hook = v.at(...this.hook())
    ctx.beginPath()
    for (const [x, y] of corners({ ...lot, r: lot.r * 0.82 })) { ctx.moveTo(...hook); ctx.lineTo(...v.at(x, y, z)) }
    ctx.strokeStyle = look.wire
    ctx.lineWidth = 0.8
    ctx.stroke()
  }
}

// ── Notes on the drawing ──

/** A small label with a leader line to the thing it names. */
export function tag(ctx: Ctx, from: P2, to: P2, text: string, look: Look, { hue, strong = false, max = 220 }: { hue?: string; strong?: boolean; max?: number } = {}) {
  ctx.font = `600 12px ${SANS}`
  let t = text
  while (t.length > 4 && ctx.measureText(t).width > max) t = `${t.slice(0, -2).trimEnd()}…`
  const w = ctx.measureText(t).width + (hue ? 34 : 22)
  const right = to[0] >= from[0]
  const x = right ? to[0] : to[0] - w
  trace(ctx, [from, [to[0] + (right ? -10 : 10), to[1]], to], false)
  ctx.strokeStyle = strong ? look.primary : look.soft
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(from[0], from[1], 2.4, 0, 7)
  ctx.fillStyle = strong ? look.primary : look.soft
  ctx.fill()
  ctx.beginPath()
  ctx.roundRect(x, to[1] - 13, w, 26, 7)
  ctx.fillStyle = look.card
  ctx.fill()
  ctx.strokeStyle = strong ? look.primary : look.line
  ctx.stroke()
  if (hue) { ctx.fillStyle = hue; ctx.beginPath(); ctx.roundRect(x + 10, to[1] - 4.500, 9, 9, 2.5); ctx.fill() }
  ctx.fillStyle = look.ink
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(t, x + (hue ? 25 : 11), to[1] + 0.5)
  return w
}

/** An architect's level mark: a line, a small triangle and a name. */
export function level(ctx: Ctx, from: P2, len: number, text: string, color: string, look: Look) {
  const [x, y] = from
  ctx.setLineDash([5, 4])
  line(ctx, [[x, y], [x + len, y]], color, 1.3)
  ctx.setLineDash([])
  shape(ctx, [[x + len - 12, y - 8], [x + len, y - 8], [x + len - 6, y - 1]], color)
  ctx.font = `500 10.5px ${MONO}`
  ctx.fillStyle = look.dark ? color : look.deep
  ctx.textAlign = 'left'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, x + len + 7, y - 4)
}
/** Words lying flat on the ground, reading along x. */
export function onGround(ctx: Ctx, v: View, text: string, x: number, y: number, size: number, color: string) {
  const o = v.at(x, y)
  const ex = v.at(x + 1, y)
  const ey = v.at(x, y + 1)
  const k = size / 40
  ctx.save()
  ctx.transform((ex[0] - o[0]) * k, (ex[1] - o[1]) * k, (ey[0] - o[0]) * k, (ey[1] - o[1]) * k, o[0], o[1])
  ctx.font = `650 40px ${SANS}`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}
export function caption(ctx: Ctx, at: P2, text: string, color: string, weight = 500, size = 12) {
  ctx.font = `${weight} ${size}px ${SANS}`
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(text, ...at)
}
/** A flag on the roof: builders really do this when the last storey is up. */
export function flag(ctx: Ctx, v: View, x: number, y: number, z: number, t: number, look: Look, hue: string) {
  const [bx, by] = v.at(x, y, z)
  const u = v.scale * 0.5
  line(ctx, [[bx, by], [bx, by - u * 1.7]], look.wire, 1.3)
  ctx.beginPath()
  const wave = (i: number) => Math.sin(t * 4 - i * 0.9) * u * 0.06 * (i / 4)
  for (let i = 0; i <= 4; i++) { const p: P2 = [bx + (u * i) / 4, by - u * 1.7 + wave(i)]; if (i) ctx.lineTo(...p); else ctx.moveTo(...p) }
  for (let i = 4; i >= 0; i--) ctx.lineTo(bx + (u * i) / 4, by - u * 1.08 + wave(i))
  ctx.closePath()
  ctx.fillStyle = hue
  ctx.fill()
}
