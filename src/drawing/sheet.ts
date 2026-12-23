import { calm, type Ctx, View } from './iso'
import { readLook } from './parts'

/**
 * One animated drawing on a canvas. It draws only while something moves, rests out of sight, follows the
 * theme, and goes straight to the finished picture for people who prefer less motion.
 */
export abstract class Sheet<P> {
  protected v = new View()
  protected w = 0
  protected h = 0
  protected t = 0
  protected look = readLook()
  protected still = calm()
  /** seconds of quiet background movement left before everything comes to rest */
  protected awake = 0
  private raf = 0
  private last = 0
  private seen = true
  private off: (() => void)[] = []

  constructor(protected cv: HTMLCanvasElement, protected p: P) {
    const ro = new ResizeObserver(() => this.wake(0))
    ro.observe(cv)
    const io = new IntersectionObserver(([x]) => { this.seen = x.isIntersecting; if (this.seen) this.wake(0) })
    io.observe(cv)
    const theme = new MutationObserver(() => { this.look = readLook(); this.wake(0) })
    theme.observe(document.documentElement, { attributeFilter: ['data-theme'] })
    const show = () => this.wake(0)
    document.addEventListener('visibilitychange', show)
    void document.fonts?.ready.then(show)
    this.off = [() => ro.disconnect(), () => io.disconnect(), () => theme.disconnect(), () => document.removeEventListener('visibilitychange', show)]
  }

  /** Draws one frame. Answers whether anything is still on its way somewhere. */
  protected abstract draw(ctx: Ctx, dt: number): boolean

  set(p: P) { this.p = p; this.wake() }
  /** Quiet movement lasts a few seconds, then everything stands still. */
  wake(seconds = 5) {
    this.awake = Math.max(this.awake, seconds)
    if (!this.raf) { this.last = 0; this.raf = requestAnimationFrame(this.frame) }
  }

  private frame = (now: number) => {
    this.raf = 0
    if (!this.seen || document.hidden) return
    const dt = this.last ? Math.min((now - this.last) / 1000, 0.05) : 0.016
    if (this.still) { for (let i = 0; i < 80 && this.paint(0.12); i++); this.awake = 0; return }
    // Half speed is plenty once only the background moves.
    if (this.last && this.awake > 0 && !this.lively && now - this.last < 30) { this.raf = requestAnimationFrame(this.frame); return }
    this.last = now
    this.lively = this.paint(dt)
    this.awake = Math.max(0, this.awake - dt)
    if (this.lively || this.awake > 0) this.raf = requestAnimationFrame(this.frame)
  }
  private lively = true

  private paint(dt: number) {
    const { clientWidth: w, clientHeight: h } = this.cv
    if (!w || !h) return false
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5)
    if (this.cv.width !== Math.round(w * dpr) || this.cv.height !== Math.round(h * dpr)) { this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr) }
    this.w = w
    this.h = h
    this.t += dt
    const ctx = this.cv.getContext('2d')!
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    ctx.clearRect(0, 0, w, h)
    ctx.globalAlpha = 1
    ctx.lineJoin = 'round'
    return this.draw(ctx, dt)
  }

  dispose() { cancelAnimationFrame(this.raf); this.raf = -1; for (const f of this.off) f() }
}
