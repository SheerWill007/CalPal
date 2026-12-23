import type { Key } from '../lib/date'
import { HUE } from '../lib/palette'
import type { Hatch } from '../lib/types'
import { clamp, type Ctx, ISO, line, settle, shape } from './iso'
import { caption, ghost, type Lot, MONO, plate, roof, shadow, sheen, storey } from './parts'
import { Sheet } from './sheet'

export interface WeekProps {
  days: { key: Key; name: string; hues: (Hatch | 'none')[]; now: boolean; ahead: boolean }[]
  goal: number
}

/** Seven days side by side, each as tall as what was finished, against the goal. */
export class WeekSheet extends Sheet<WeekProps> {
  private intro = 0
  private grown: number[] = []
  set(p: WeekProps) {
    if (p.days[0]?.key !== this.p.days[0]?.key) this.grown = [] // another week goes up from the ground
    super.set(p)
  }
  protected draw(ctx: Ctx, dt: number) {
    const { p, w, h, look, v } = this
    let busy = this.intro < 1
    this.intro = Math.min(1, this.intro + dt / 1.4)
    const small = w < 480
    const edge = small ? 57 : 62 // room for the goal's name
    const step = (w - edge) / 7
    // Lots sit on the diagonal, so on paper they stand in a row.
    v.turn(ISO.yaw, ISO.pitch)
    v.scale = Math.min(step / 2.92, 62)
    v.ox = 0
    const most = Math.max(p.goal, 3, ...p.days.map((d) => d.hues.length))
    const base = h - 34 - 0.86 * v.scale
    const f = Math.min(small ? 1.15 : 0.56, // narrow towers need taller storeys to be read
       (base - 34 - 0.6 * v.scale) / (most * v.cp * v.scale))
    v.oy = base
    p.days.forEach((d, i) => {
      v.ox = edge + step * (i + 0.5)
      const lot: Lot = { x: 0, y: 0, r: 0.66 }
      const k = settle(this.intro * 1.7 - i * 0.09)
      plate(ctx, v, -0.98, -0.98, 0.98, 0.98, look, k, 0.49)
      if (d.now) shape(ctx, [v.at(-0.98, -0.98), v.at(0.98, -0.98), v.at(0.98, 0.98), v.at(-0.98, 0.98)], null, look.primary, 1.6)
      const goal = d.hues.length
      const now = this.grown[i] ?? 0
      if (Math.abs(goal - now) > 0.01) { busy = true; this.grown[i] = now + Math.sign(goal - now) * Math.min(Math.abs(goal - now), dt * 7) * (this.intro > i * 0.06 ? 1 : 0) } else this.grown[i] = goal
      const up = this.grown[i]
      shadow(ctx, v, lot, up * f, look)
      if (up > 0) {
        for (let n = 0; n < Math.ceil(up); n++) { ctx.globalAlpha = clamp(up - n); storey(ctx, v, lot, n * f, f, HUE[d.hues[Math.min(n, goal - 1)] ?? 'none'], look, { bays: 4, seed: i * 20 + n, width: 0.9 }) }
        ctx.globalAlpha = 1
        if (up === goal) { sheen(ctx, v, lot, up * f, look); roof(ctx, v, lot, up * f, look, 1, 0.9) }
      } else if (d.now || d.ahead) { ctx.globalAlpha = k * (d.now ? 1 : 0.55); ghost(ctx, v, lot, 0, f, d.now ? look.primary : look.ghost, look); ctx.globalAlpha = 1 }
      caption(ctx, [v.ox, h - 13], d.name, d.now ? look.primary : look.soft, d.now ? 700 : 550, 13)
      if (goal && this.intro === 1) {
        const [, y] = v.at(-0.66, -0.66, up * f)
        ctx.font = `600 12px ${MONO}`
        ctx.fillStyle = look.ink
        ctx.textAlign = 'center'
        ctx.textBaseline = 'alphabetic'
        ctx.fillText(String(goal), v.ox, Math.min(y, v.at(-0.66, 0.66, up * f)[1]) - 0.86 * v.scale * 0.66 - 9)
      }
    })
    // The goal runs straight through the week
    const gy = base - p.goal * f * v.cp * v.scale
    ctx.globalAlpha = settle(this.intro * 2 - 1)
    ctx.setLineDash([6, 5])
    line(ctx, [[edge - 8, gy], [edge - 8 + (w - edge + 8) * settle(this.intro * 2 - 0.9), gy]], look.dark ? look.signal : look.deep, 1.3)
    ctx.setLineDash([])
    ctx.font = `600 10.5px ${MONO}`
    const text = `Goal ${p.goal}`
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.fillStyle = look.dark ? look.signal : look.deep
    ctx.fillText(text, 0, gy + 0.5)
    ctx.globalAlpha = 1
    return busy
  }
}
