import { HUE } from '../lib/palette'
import type { Hatch } from '../lib/types'
import { block, clamp, type Ctx, fade, follow, ISO, line, settle, shape, smooth } from './iso'
import { Crane, flag, frame, hoist, type Lot, MONO, plate, roof, shadow, sheen, SLING, stack, storey } from './parts'
import { Sheet } from './sheet'

export interface TowerProps {
  minutes: number
  /** when the clock runs out, or null while it stands still */
  endsAt: number | null
  leftMs: number
  hue: Hatch | 'none'
  mode: 'focus' | 'break'
  /** the height can be dragged */
  free: boolean
}
const HERE: Lot = { x: 0, y: 0, r: 1 }
const YARD: Lot = { x: 1.12, y: 2.86, r: 1 }

/** A tower that gains one storey a minute. Its height is the time. */
export class TowerSheet extends Sheet<TowerProps> {
  private crane = new Crane(-1.82, -1.82, 5.5)
  private intro = 0
  private high = 0
  private top = 0
  private set1 = false

  set(p: TowerProps) { super.set(p) }

  /** Where the hook is during one storey: fetch, lift, swing in, lower. */
  private pose(t: number, z: number, f: number) {
    const c = this.crane
    const polar = (x: number, y: number) => ({ a: Math.atan2(y - c.y, x - c.x), r: Math.hypot(x - c.x, y - c.y) })
    const [yard, home] = [polar(YARD.x, YARD.y), polar(0, 0)]
    const high = c.h - 0.5
    const land = z + f + SLING
    const keys: [number, { a: number; r: number }, number][] = [[0, home, land], [0.07, home, high], [0.2, yard, high], [0.3, yard, 0.1 + f + SLING], [0.34, yard, 0.1 + f + SLING], [0.56, yard, high], [0.76, home, high], [0.97, home, land], [1, home, land]]
    const i = Math.max(0, keys.findIndex((k) => k[0] >= t) - 1)
    const [k, n] = [keys[i], keys[Math.min(i + 1, keys.length - 1)]]
    const e = smooth((t - k[0]) / Math.max(0.0001, n[0] - k[0]))
    c.pose({ a: k[1].a + (n[1].a - k[1].a) * e, r: k[1].r + (n[1].r - k[1].r) * e, z: k[2] + (n[2] - k[2]) * e })
    return t > 0.32
  }

  protected draw(ctx: Ctx, dt: number) {
    const { p, w, h, look, v } = this
    let busy = this.intro < 1
    this.intro = Math.min(1, this.intro + dt / 1.3)
    const idle = Math.min(1, this.awake / 2.5)
    const resting = p.mode === 'break'
    const left = p.endsAt ? Math.max(0, p.endsAt - Date.now()) : p.leftMs
    const passed = clamp(p.minutes - left / 6e4, 0, p.minutes)
    const running = p.endsAt !== null
    if (running) this.awake = Math.max(this.awake, 3)
    const hue = p.hue === 'none' ? look.primary : HUE[p.hue]

    // Longer sessions are taller, with finer storeys
    const count = resting ? 25 : p.minutes
    const want = resting ? 5.2 : 4.1 + p.minutes * 0.042
    if (!this.high) this.high = want
    if (Math.abs(this.high - want) > 0.004) busy = true
    this.high = follow(this.high, want, dt, 7)
    const f = this.high / count
    const crown = this.high + 1.3
    const scale = Math.min((h - 22) / ((crown + 1) * v.cp + 2.95), w / 9.8)
    if (!this.set1) { v.scale = scale; this.set1 = true }
    if (Math.abs(scale - v.scale) > 0.02) busy = true
    v.scale = follow(v.scale, scale, dt, 6)
    v.turn(ISO.yaw, ISO.pitch)
    v.ox = w / 2 - v.scale * 0.35
    // On a tall sheet the site sits a little above the bottom rather than at its foot.
    v.oy = h - 12 - 2.82 * v.scale - Math.max(0, h - 22 - ((crown + 1) * v.cp + 2.95) * v.scale) * 0.42

    const whole = Math.floor(passed + 1e-6)
    const part = passed - whole
    const started = running || passed > 0
    const up = resting ? count : started ? Math.min(count, whole + 1) : 0
    const complete = !resting && passed >= count

    plate(ctx, v, -2.5, -2.5, 2.4, 4.2, look, this.intro)
    for (const [x, y] of [[-2.5, -2.5], [2.4, -2.5], [-2.5, 4.2], [2.4, 4.2]]) line(ctx, [v.at(x + (x < 0 ? 0.24 : -0.24), y), v.at(x, y), v.at(x, y + (y < 0 ? 0.24 : -0.24))], look.wire, 1.6)
    shadow(ctx, v, HERE, up * f, look)
    if (!up) { block(ctx, v, -1.06, -1.06, 0, 1.06, 1.06, 0.05, look.slab); frame(ctx, v, HERE, 0.05, 0.22, look) }
    this.crane.mast(ctx, v, look, this.intro * 1.5)

    const fine = f * v.cp * v.scale < 6.4
    for (let i = 0; i < up; i++) {
      const last = !resting && i === up - 1 && !complete
      if (fine && !last) { // too small for slabs: one glazed band with a line, heavier every fifth
        storey(ctx, v, HERE, i * f, f, hue, look, { bays: 6, seed: i, plain: true, width: i % 5 === 0 ? 1 : 0.6 })
      } else storey(ctx, v, HERE, i * f, f, hue, look, { bays: 6, seed: i, glaze: last ? smooth(part) : 1, lamps: resting ? clamp(passed / p.minutes) : 0 })
    }
    if (up > 1) sheen(ctx, v, HERE, (up - (complete || resting ? 0 : 1)) * f, look)

    // The rest, as a dashed outline with a line every five minutes
    const seen = settle(this.intro * 2 - 0.8)
    if (up < count) {
      ctx.globalAlpha = seen
      const [z0, z1] = [up * f, count * f]
      const ring: [number, number][] = [[-1, -1], [-1, 1], [1, 1], [1, -1]]
      for (const { a, b, right } of v.faces(-1, -1, 1, 1)) shape(ctx, [v.at(...a, z0), v.at(...b, z0), v.at(...b, z1), v.at(...a, z1)], fade(hue, right ? 0.12 : 0.08))
      ctx.setLineDash([4, 4])
      for (const [x, y] of ring.slice(0, 3)) line(ctx, [v.at(x, y, z0), v.at(x, y, z1)], hue, 1.2)
      ctx.setLineDash([])
      for (let m = Math.ceil((up + 1) / 5) * 5; m < count; m += 5) line(ctx, [v.at(-1, -1, m * f), v.at(-1, 1, m * f), v.at(1, 1, m * f)], fade(hue, 0.28))
      ctx.setLineDash([4, 4])
      shape(ctx, ring.map(([x, y]) => v.at(x, y, z1)), fade(hue, 0.07), hue, 1.2)
      ctx.setLineDash([])
      ctx.globalAlpha = 1
    }
    const topped = clamp(this.top + (complete || resting ? dt * 1.6 : -dt * 5))
    if (topped !== this.top) busy = true
    this.top = topped
    if (topped > 0) {
      roof(ctx, v, HERE, count * f, look, settle(topped))
      if (complete && topped > 0.7) flag(ctx, v, 0.76, -0.76, count * f + 0.1, this.t * idle, look, hue)
    }
    if (!resting) this.ruler(ctx, passed, count, f, seen, complete)
    if (!complete && !resting) {
      if (up > 2) hoist(ctx, v, 0.42, 1.07, (up - 1) * f, running ? 0.5 - Math.cos(passed * Math.PI * 2 * 2.5) * 0.5 : 0, look)
      ctx.globalAlpha = seen
      stack(ctx, v, YARD, Array(Math.min(5, count - up)).fill(hue), look)
      ctx.globalAlpha = 1
    }

    this.crane.move(dt, crown, idle)
    if (started && up < count && !resting) {
      if (this.pose(part, up * f, f)) {
        const [x, y, z] = this.crane.hook()
        const lot = { x, y, r: 1 }
        this.crane.slings(ctx, v, lot, z - SLING, look)
        storey(ctx, v, lot, z - SLING - f, f, hue, look, { glaze: 0, bays: 6 })
      }
    }
    this.crane.arm(ctx, v, look, this.intro * 2 - 0.8)
    return busy
  }

  /** The height as time: a dimension line, with a handle while it can still be changed. */
  private ruler(ctx: Ctx, passed: number, count: number, f: number, seen: number, complete: boolean) {
    const { v, look, w, p } = this
    const [bx, by] = v.at(1, 1)
    const x = Math.min(bx + v.scale * 1.55, w - 66)
    const top = by - count * f * v.cp * v.scale
    ctx.globalAlpha = seen
    line(ctx, [[bx + 8, top], [x + 7, top]], look.ghost)
    line(ctx, [[x, by], [x, top]], look.wire, 1.2)
    ctx.font = `500 10.5px ${MONO}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    for (let m = 0; m <= count; m += 5) {
      const y = by - (m * f) * v.cp * v.scale
      line(ctx, [[x - 4, y + 4], [x + 4, y - 4]], look.wire, 1.2)
      const clear = Math.abs(y - top) > 13 && (count <= 30 || m % 15 === 0)
      if (clear && m) { ctx.fillStyle = m <= passed ? look.ink : look.soft; ctx.fillText(String(m), x + 11, y) }
    }
    ctx.fillStyle = look.ink
    ctx.font = `600 11.5px ${MONO}`
    ctx.fillText(`${count} min`, x + 13, top)
    if (p.free) {
      ctx.fillStyle = look.primary
      ctx.strokeStyle = look.card
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.roundRect(x - 8, top - 8, 16, 16, 4)
      ctx.fill()
      ctx.stroke()
      ctx.beginPath()
      ctx.moveTo(x - 3, top - 1.500); ctx.lineTo(x, top - 4.500); ctx.lineTo(x + 3, top - 1.500)
      ctx.moveTo(x - 3, top + 1.500); ctx.lineTo(x, top + 4.500); ctx.lineTo(x + 3, top + 1.500)
      ctx.strokeStyle = '#fff'
      ctx.lineWidth = 1.4
      ctx.stroke()
    } else if (passed > 0 && !complete) {
      const y = by - passed * f * v.cp * v.scale
      shape(ctx, [[x - 13, y - 5], [x - 13, y + 5], [x - 4, y]], look.dark ? look.signal : look.deep)
    }
    ctx.globalAlpha = 1
  }
  /** Whether a point is close enough to take hold of the handle. */
  grabs(x: number, y: number) {
    const [bx, by] = this.v.at(1, 1)
    const hx = Math.min(bx + this.v.scale * 1.55, this.w - 66)
    return Math.abs(x - hx) < 34 && y < by + 20
  }
}
