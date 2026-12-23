/** Orthographic drawing. World: x to the right, y towards the viewer, z up. */
export type P2 = [number, number]
export type P3 = [number, number, number]
export type Ctx = CanvasRenderingContext2D

export const ISO = { yaw: -Math.PI / 4, pitch: Math.asin(1 / Math.sqrt(3)) }

/** The angle and scale a drawing is seen from. */
export class View {
  yaw = 0
  pitch = 0
  private s = 0
  private c = 1
  private sp = 0
  cp = 1
  constructor(yaw = ISO.yaw, pitch = ISO.pitch, public scale = 1, public ox = 0, public oy = 0) { this.turn(yaw, pitch) }
  turn(yaw: number, pitch: number) {
    this.yaw = yaw
    this.pitch = pitch
    this.s = Math.sin(yaw)
    this.c = Math.cos(yaw)
    this.sp = Math.sin(pitch)
    this.cp = Math.cos(pitch)
    return this
  }
  at(x: number, y: number, z = 0): P2 {
    return [this.ox + (x * this.c - y * this.s) * this.scale, this.oy + ((x * this.s + y * this.c) * this.sp - z * this.cp) * this.scale]
  }
  /** Larger is nearer the viewer. */
  near(x: number, y: number) { return x * this.s + y * this.c }
  /** A point on screen, back on the ground. */
  ground(px: number, py: number): P2 {
    const rx = (px - this.ox) / this.scale
    const ry = (py - this.oy) / this.scale / Math.max(this.sp, 0.01)
    return [rx * this.c + ry * this.s, -rx * this.s + ry * this.c]
  }
  /** The side faces of a block that can be seen, each from its left edge to its right. */
  faces(x0: number, y0: number, x1: number, y1: number) {
    const all: { n: P2; a: P2; b: P2 }[] = [
      { n: [1, 0], a: [x1, y1], b: [x1, y0] }, { n: [-1, 0], a: [x0, y0], b: [x0, y1] }, { n: [0, 1], a: [x0, y1], b: [x1, y1] }, { n: [0, -1], a: [x1, y0], b: [x0, y0] },
    ]
    return all.filter(({ n }) => n[0] * this.s + n[1] * this.c > 0.001).map((f) => ({ ...f, right: f.n[0] * this.c - f.n[1] * this.s > 0 }))
  }
}

export function trace(ctx: Ctx, pts: P2[], close = true) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}
export function shape(ctx: Ctx, pts: P2[], fill: string | CanvasGradient | null, stroke?: string | null, width = 1) {
  trace(ctx, pts)
  if (fill) { ctx.fillStyle = fill; ctx.fill() }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = width; ctx.stroke() }
}
export function line(ctx: Ctx, pts: P2[], stroke: string, width = 1) {
  trace(ctx, pts, false)
  ctx.strokeStyle = stroke
  ctx.lineWidth = width
  ctx.stroke()
}

export interface Paint { top: string; left: string; right: string; edge: string }
/** A plain block. */
export function block(ctx: Ctx, v: View, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, p: Paint, width = 1) {
  for (const { a, b, right } of v.faces(x0, y0, x1, y1)) shape(ctx, [v.at(...a, z0), v.at(...b, z0), v.at(...b, z1), v.at(...a, z1)], right ? p.right : p.left, p.edge, width)
  shape(ctx, [v.at(x0, y0, z1), v.at(x1, y0, z1), v.at(x1, y1, z1), v.at(x0, y1, z1)], p.top, p.edge, width)
}

const hexes = new Map<string, [number, number, number]>()
const rgb = (h: string) => {
  let v = hexes.get(h)
  // The build shortens #ffffff to #fff, so both forms arrive here.
  if (!v) { const n = parseInt(h.length === 4 ? h.slice(1).replace(/./g, '$&$&') : h.slice(1), 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; hexes.set(h, v) }
  return v
}
export const mix = (a: string, b: string, t: number) => {
  const [p, q] = [rgb(a), rgb(b)]
  return `#${p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, '0')).join('')}`
}
export const fade = (h: string, a: number) => { const [r, g, b] = rgb(h); return `rgba(${r},${g},${b},${a})` }

export const clamp = (n: number, a = 0, b = 1) => Math.min(b, Math.max(a, n))
export const smooth = (t: number) => { const x = clamp(t); return x * x * (3 - 2 * x) }
/** Settles gently: the one curve used for things that arrive. */
export const settle = (t: number) => 1 - (1 - clamp(t)) ** 3
export const follow = (now: number, goal: number, dt: number, speed: number) => now + (goal - now) * (1 - Math.exp(-dt * speed))
/** The same "random" number for the same place, so façades never flicker. */
export const chance = (a: number, b = 0, c = 0) => { const n = Math.sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453; return n - Math.floor(n) }
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
