import type { Floor } from '../lib/build'
import type { Key } from '../lib/date'
import { HUE } from '../lib/palette'
import type { Hatch } from '../lib/types'
import { block, clamp, type Ctx, follow, ISO, line, settle, shape } from './iso'
import { caption, Crane, flag, frame, ghost, hoist, level, type Lot, plate, roof, shadow, sheen, SLING, stack, storey, tag } from './parts'
import { Sheet } from './sheet'

export interface SiteProps {
  /** finished today */
  floors: Floor[]
  /** still to do today, in order */
  waiting: { id: string; hue: Hatch | 'none'; title: string }[]
  goal: number
  /** the days before, yesterday first */
  past: { day: Key; label: string; hues: (Hatch | 'none')[] }[]
  /** the one to point out */
  point: string | null
  onLand?: () => void
}
interface Up { id: string; hue: string; seed: number; z: number; glaze: number; seen: number; wait: number; gone?: boolean }

const HERE: Lot = { x: 0, y: 0, r: 0.95 }
const YARD: Lot = { x: 1.02, y: 2.72, r: 0.95 }
const PLATE = [-2.35, -2.35, 2.25, 3.95] as const
const STOREY = 0.52
const TALLEST = 4.7
const seedOf = (s: string) => { let h = 7; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) % 9973; return h }

/** Today's building: everything finished is a storey, and the crane sets each new one in place. */
export class SiteSheet extends Sheet<SiteProps> {
  private up: Up[] = []
  private coming: { f: Floor; hue: string }[] = []
  private crane = new Crane(-1.72, -1.72, 5.3)
  private f = STOREY
  private intro = 0
  private top = 0
  private goalZ = 0
  private lean = 0
  private leanTo = 0
  private quiet = 0
  private started = false

  set(p: SiteProps) {
    this.p = p
    const known = new Set([...this.up.filter((u) => !u.gone).map((u) => u.id), ...this.coming.map((c) => c.f.id)])
    const wanted = new Set(p.floors.map((f) => f.id))
    for (const u of this.up) if (!wanted.has(u.id)) u.gone = true
    this.coming = this.coming.filter((c) => wanted.has(c.f.id))
    const fresh = p.floors.filter((f) => !known.has(f.id))
    // The crane brings what was just finished. A whole pile at once, say after a sync, simply assembles.
    fresh.forEach((f, i) => (!this.started || fresh.length > 3 || this.still ? this.stand(f, (this.started ? 0 : 0.45) + i * 0.13) : this.bring(f)))
    this.started = true
    this.wake()
  }
  /** Follows the pointer by a few degrees. */
  look3(x: number) { this.leanTo = clamp(x, -1, 1) * 0.085; this.wake(3) }

  private stand(f: Floor, wait: number, landed = false) {
    this.up.push({ id: f.id, hue: HUE[f.hue], seed: seedOf(f.id), z: this.f * this.up.filter((u) => !u.gone).length, glaze: landed ? 0 : 1, seen: landed ? 1 : 0, wait })
  }
  private bring(f: Floor) {
    const job = { f, hue: HUE[f.hue] }
    this.coming.push(job)
    this.crane.deliver({
      from: [YARD.x, YARD.y, 0.1], h: this.f, to: () => [HERE.x, HERE.y, this.f * this.up.filter((u) => !u.gone).length],
      land: () => {
        if (!this.coming.includes(job)) return
        this.coming = this.coming.filter((c) => c !== job)
        this.stand(f, 0, true)
        this.p.onLand?.()
      },
    })
  }

  protected draw(ctx: Ctx, dt: number) {
    const { p, w, h, look, v } = this
    let busy = this.intro < 1
    this.intro = Math.min(1, this.intro + dt / 1.5)
    const idle = Math.min(1, this.awake / 2.5) // background movement fades out rather than stopping dead
    const total = p.floors.length + p.waiting.length
    const want = Math.min(STOREY, TALLEST / Math.max(1, total))
    if (Math.abs(want - this.f) > 0.0005) busy = true
    this.f = follow(this.f, want, dt, 5)
    const f = this.f

    // Frame: today stands right of the middle on a wide sheet, leaving room for words
    const crown = Math.max(2.9, Math.max(total, p.goal) * f + 1.25)
    const wide = w > 640
    const scale = Math.min((h - 26) / ((crown + 1) * v.cp + 2.75), wide ? w / 17 : w / 9.2)
    if (this.quiet === 0) v.scale = scale
    if (Math.abs(scale - v.scale) > 0.02) busy = true
    v.scale = follow(v.scale, scale, dt, 5)
    this.quiet = 1
    this.lean = follow(this.lean, this.leanTo, dt, 6)
    if (Math.abs(this.lean - this.leanTo) > 0.001) busy = true
    v.turn(ISO.yaw + this.lean, ISO.pitch)
    v.ox = wide ? w * 0.685 : w * 0.47
    v.oy = h - 14 - 2.66 * v.scale

    // The days before, along the street
    const room = wide ? Math.ceil((v.ox / v.scale / 1.414 - 2.6) / 2.55) : 0 // no space for them on a phone
    p.past.slice(0, Math.max(0, room)).forEach((d, i) => {
      const s = -(4.02 + i * 2.55)
      const lot = { x: s, y: s, r: 0.78 }
      const k = settle(this.intro * 1.6 - i * 0.12)
      plate(ctx, v, s - 1.14, s - 1.14, s + 1.14, s + 1.14, look, k, 0.57)
      const each = Math.min(0.4, 3 / Math.max(1, d.hues.length))
      if (d.hues.length) {
        shadow(ctx, v, lot, d.hues.length * each * k, look)
        d.hues.forEach((hue, n) => storey(ctx, v, lot, n * each * k, each, HUE[hue], look, { bays: 4, seed: seedOf(d.day) + n, width: 0.9 }))
        sheen(ctx, v, lot, d.hues.length * each * k, look)
        roof(ctx, v, lot, d.hues.length * each * k, look, k, 0.9)
      } else ghost(ctx, v, lot, 0, 0.02, look.ghost, look)
      const [cx, cy] = v.at(s - 1.14, s + 1.14)
      caption(ctx, [cx, Math.min(cy + 15, h - 9)], d.label, look.soft)
    })

    // The site
    const built = this.up.filter((u) => !u.gone).length
    const need = this.coming.length + p.waiting.length
    plate(ctx, v, ...PLATE, look, this.intro)
    for (const [x, y] of [[PLATE[0], PLATE[1]], [PLATE[2], PLATE[1]], [PLATE[0], PLATE[3]], [PLATE[2], PLATE[3]]]) {
      const q = 0.24
      line(ctx, [v.at(x + (x < 0 ? q : -q), y), v.at(x, y), v.at(x, y + (y < 0 ? q : -q))], look.wire, 1.6)
    }
    shadow(ctx, v, HERE, built * f, look)
    if (!built) { // the footing, with bars ready for the first storey
      shape(ctx, [v.at(-1.1, -1.1), v.at(1.1, -1.1), v.at(1.1, 1.1), v.at(-1.1, 1.1)], look.slab.right, look.slab.edge)
      block(ctx, v, -1, -1, 0, 1, 1, 0.05, look.slab)
      frame(ctx, v, HERE, 0.05, 0.2, look)
    }
    this.crane.mast(ctx, v, look, this.intro * 1.5)

    // Storeys, from the ground up
    let n = 0
    for (const u of [...this.up]) {
      if (u.wait > 0) { u.wait -= dt; busy = true; if (!u.gone) n++; continue }
      const goal = n * f
      u.seen = clamp(u.seen + (u.gone ? -dt * 4 : dt * 2.4))
      if (u.gone && u.seen === 0) { this.up.splice(this.up.indexOf(u), 1); busy = true; continue }
      if (u.seen < 1 || Math.abs(u.z - goal) > 0.002) busy = true
      u.z = u.gone ? u.z : follow(u.z, goal, dt, 9)
      if (u.glaze < 1) { u.glaze = Math.min(1, u.glaze + dt * 0.95); busy = true }
      const k = settle(u.seen)
      ctx.globalAlpha = k
      storey(ctx, v, HERE, u.z + (1 - k) * (u.gone ? 0.35 : 0.8), f, u.hue, look, { glaze: u.glaze, bays: 6, seed: u.seed })
      ctx.globalAlpha = 1
      if (!u.gone) n++
    }
    const settled = this.up.every((u) => u.seen === 1 && u.glaze === 1 && !u.gone)
    if (settled && built) sheen(ctx, v, HERE, built * f, look)

    // What is still to come, and the roof once nothing is
    const next = [...this.coming.map((c) => ({ id: c.f.id, hue: c.hue, title: '' })), ...p.waiting.map((x) => ({ ...x, hue: HUE[x.hue] }))]
    const seen = settle(this.intro * 2 - 1)
    ctx.globalAlpha = seen
    next.forEach((g, i) => ghost(ctx, v, HERE, (built + i) * f, f, g.hue, look, i < this.coming.length || g.id === p.point))
    ctx.globalAlpha = 1
    const done = built > 0 && need === 0 && settled
    const topped = clamp(this.top + (done ? dt * 1.6 : -dt * 4))
    if (topped !== this.top) busy = true
    this.top = topped
    if (topped > 0) {
      roof(ctx, v, HERE, built * f, look, settle(topped))
      if (topped > 0.7) { ctx.globalAlpha = (topped - 0.7) / 0.3; flag(ctx, v, 0.72, -0.72, built * f + 0.1, this.t * idle, look, look.primary); ctx.globalAlpha = 1 }
    }

    if (need && built) hoist(ctx, v, 0.42, HERE.r + 0.07, built * f, 0.5 - Math.cos(this.t * 0.7) * 0.5 * idle, look)
    const taken = this.crane.carrying ? 1 : 0
    ctx.globalAlpha = seen
    stack(ctx, v, YARD, [...p.waiting.map((x) => HUE[x.hue]).reverse(), ...this.coming.slice(taken).reverse().map((c) => c.hue)].slice(-6), look)
    ctx.globalAlpha = 1

    // The goal, as a level mark beside the building
    const gz = p.goal * f
    if (this.goalZ === 0) this.goalZ = gz
    if (Math.abs(this.goalZ - gz) > 0.004) busy = true
    this.goalZ = follow(this.goalZ, gz, dt, 6)
    const [gx, gy] = v.at(HERE.r, HERE.r, this.goalZ)
    ctx.globalAlpha = seen
    level(ctx, [gx + 6, gy], 44, p.floors.length >= p.goal ? 'Goal met' : `Goal ${p.goal}`, look.dark ? look.signal : look.deep, look)
    ctx.globalAlpha = 1

    // The crane works above everything else
    this.crane.move(dt, crown, idle)
    if (this.crane.busy) busy = true
    if (this.crane.carrying && this.coming[0]) {
      const [x, y, z] = this.crane.hook()
      const lot = { x, y, r: HERE.r }
      this.crane.slings(ctx, v, lot, z - SLING, look)
      storey(ctx, v, lot, z - SLING - f, f, this.coming[0].hue, look, { glaze: 0, bays: 6 })
      this.crane.slings(ctx, v, lot, z - SLING, look)
    }
    this.crane.arm(ctx, v, look, this.intro * 2 - 0.8)

    // One note: the task that comes next
    const i = next.findIndex((g) => g.id === p.point && g.title)
    if (i >= 0 && this.intro > 0.8) {
      const from = v.at(HERE.r, HERE.r, (built + i + 0.5) * f)
      const y = Math.abs(from[1] - gy) < 24 ? gy - 26 : from[1] - 6
      const space = w - from[0] - 96
      if (space > 90) { ctx.globalAlpha = settle((this.intro - 0.8) * 5); tag(ctx, from, [from[0] + 54, y], next[i].title, look, { hue: next[i].hue, strong: true, max: Math.min(220, space - 30) }); ctx.globalAlpha = 1 }
    }
    return busy
  }
}
