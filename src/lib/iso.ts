/** Orthographic drawing helpers. World: x right, y towards the viewer, z up. */
export interface Cam { yaw: number; pitch: number; scale: number; ox: number; oy: number }
export type Pt = [number, number]
export interface BoxStyle { top: string; left: string; right: string; stroke: string; line?: number }

export const ISO = { yaw: -Math.PI / 4, pitch: Math.asin(1 / Math.sqrt(3)) }

export function project(c: Cam, x: number, y: number, z = 0): Pt {
  const s = Math.sin(c.yaw)
  const k = Math.cos(c.yaw)
  return [
    c.ox + (x * k - y * s) * c.scale,
    c.oy + ((x * s + y * k) * Math.sin(c.pitch) - z * Math.cos(c.pitch)) * c.scale,
  ]
}
/** Larger is nearer the viewer. */
export const depth = (c: Cam, x: number, y: number) => x * Math.sin(c.yaw) + y * Math.cos(c.yaw)

/** Screen point back to the ground plane. */
export function unproject(c: Cam, px: number, py: number): Pt {
  const s = Math.sin(c.yaw)
  const k = Math.cos(c.yaw)
  const rx = (px - c.ox) / c.scale
  const ry = (py - c.oy) / c.scale / Math.max(Math.sin(c.pitch), 0.01)
  return [rx * k + ry * s, -rx * s + ry * k]
}

export function path(ctx: CanvasRenderingContext2D, pts: Pt[], close = true) {
  ctx.beginPath()
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
  if (close) ctx.closePath()
}

/** The one or two side faces that look towards the viewer, as ground edges. */
export function sides(c: Cam, x0: number, y0: number, x1: number, y1: number) {
  const s = Math.sin(c.yaw)
  const k = Math.cos(c.yaw)
  const all: { n: Pt; a: Pt; b: Pt }[] = [
    { n: [1, 0], a: [x1, y1], b: [x1, y0] },
    { n: [-1, 0], a: [x0, y0], b: [x0, y1] },
    { n: [0, 1], a: [x0, y1], b: [x1, y1] },
    { n: [0, -1], a: [x1, y0], b: [x0, y0] },
  ]
  return all
    .filter(({ n }) => n[0] * s + n[1] * k > 0.001)
    .map((f) => ({ ...f, right: f.n[0] * k - f.n[1] * s > 0 }))
}

export function box(ctx: CanvasRenderingContext2D, c: Cam, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, st: BoxStyle) {
  ctx.lineWidth = st.line ?? 1
  ctx.strokeStyle = st.stroke
  ctx.lineJoin = 'round'
  for (const { a, b, right } of sides(c, x0, y0, x1, y1)) {
    path(ctx, [project(c, ...a, z0), project(c, ...b, z0), project(c, ...b, z1), project(c, ...a, z1)])
    ctx.fillStyle = right ? st.right : st.left
    ctx.fill()
    ctx.stroke()
  }
  path(ctx, [project(c, x0, y0, z1), project(c, x1, y0, z1), project(c, x1, y1, z1), project(c, x0, y1, z1)])
  ctx.fillStyle = st.top
  ctx.fill()
  ctx.stroke()
}

/** A horizontal line wrapped around the visible sides at height z. */
export function band(ctx: CanvasRenderingContext2D, c: Cam, x0: number, y0: number, x1: number, y1: number, z: number) {
  for (const { a, b } of sides(c, x0, y0, x1, y1)) {
    path(ctx, [project(c, ...a, z), project(c, ...b, z)], false)
    ctx.stroke()
  }
}

/** Text lying flat on the ground, reading along x. */
export function groundText(ctx: CanvasRenderingContext2D, c: Cam, dpr: number, text: string, x: number, y: number, size: number) {
  const o = project(c, x, y)
  const ex = project(c, x + 1, y)
  const ey = project(c, x, y + 1)
  const k = (size / 40) * dpr
  ctx.save()
  ctx.setTransform((ex[0] - o[0]) * k, (ex[1] - o[1]) * k, (ey[0] - o[0]) * k, (ey[1] - o[1]) * k, o[0] * dpr, o[1] * dpr)
  ctx.font = '600 40px "Archivo Variable", sans-serif'
  ctx.fillText(text, 0, 0)
  ctx.restore()
}

export interface CraneSpec { x: number; y: number; h: number; jib: number; turn: number; reach: number; hook: number; back?: number }
/** Tower crane as line work. Returns where the hook ends, in world units. */
export function crane(ctx: CanvasRenderingContext2D, c: Cam, { x, y, h, jib, turn, reach, hook, back: tail = 0.34 }: CraneSpec, color: string, unit: number) {
  const dx = Math.cos(turn)
  const dy = Math.sin(turn)
  const w = unit * 0.28
  const line = (...p: [number, number, number][]) => { path(ctx, p.map((q) => project(c, ...q)), false); ctx.stroke() }
  ctx.strokeStyle = color
  ctx.lineWidth = 1.1
  // mast: two rails with lacing
  const px = Math.cos(c.yaw) * w
  const py = -Math.sin(c.yaw) * w
  line([x - px, y - py, 0], [x - px, y - py, h])
  line([x + px, y + py, 0], [x + px, y + py, h])
  const n = Math.max(3, Math.round(h / (unit * 0.75)))
  const lace: [number, number, number][] = Array.from({ length: n + 1 }, (_, i) => [x + (i % 2 ? px : -px), y + (i % 2 ? py : -py), (h * i) / n])
  line(...lace)
  // jib, counter-jib, apex and ties
  const t = h + unit * 0.45
  const back = -jib * tail
  const apex: [number, number, number] = [x, y, h + unit * 1.5]
  const at = (r: number, z: number): [number, number, number] => [x + dx * r, y + dy * r, z]
  line(at(back, h), at(jib, h))
  line(at(0, t), at(jib, h))
  const m = Math.max(4, Math.round(jib / (unit * 0.7)))
  line(...Array.from({ length: m + 1 }, (_, i): [number, number, number] => {
    const f = i / m
    return at(jib * f, i % 2 ? h : h + (t - h) * (1 - f))
  }))
  line(apex, at(back, h))
  line(apex, at(jib * 0.72, h + (t - h) * 0.28))
  line([x, y, h], apex)
  // counterweight and cable
  ctx.lineWidth = unit * c.scale * 0.42
  line(at(back, h - unit * 0.3), at(back * 0.72, h - unit * 0.3))
  ctx.lineWidth = 1
  line(at(reach, h), at(reach, hook))
  return at(reach, hook)
}

export interface Ink { paper: string; side: string; shade: string; ink: string; line: string; faint: string; accent: string; accentSide: string; accentText: string; onInk: string }
export function readInk(): Ink {
  const s = getComputedStyle(document.documentElement)
  const v = (n: string) => s.getPropertyValue(n).trim()
  return {
    paper: v('--raised'), side: v('--side'), shade: v('--shade'), ink: v('--ink'), line: v('--line'), faint: v('--faint'),
    accent: v('--accent'), accentSide: v('--accent-side'), accentText: v('--accent-text'), onInk: v('--paper'),
  }
}

/** Sizes a canvas to its box at device resolution. */
export function fitCanvas(cv: HTMLCanvasElement) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
  const w = cv.clientWidth
  const h = cv.clientHeight
  if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
    cv.width = Math.round(w * dpr)
    cv.height = Math.round(h * dpr)
  }
  const ctx = cv.getContext('2d')!
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  ctx.clearRect(0, 0, w, h)
  return { ctx, w, h, dpr }
}
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const MONO = '"Martian Mono Variable", ui-monospace, monospace'
