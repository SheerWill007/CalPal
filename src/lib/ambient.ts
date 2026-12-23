import { audio } from './extras'
import type { Ambient } from './types'

export const AMBIENTS: [Ambient, string][] = [['off', 'Off'], ['rain', 'Rain'], ['waves', 'Waves'], ['deep', 'Deep hum']]
let playing: { kind: Ambient; out: GainNode; stop: () => void } | null = null
let noise: AudioBuffer | null = null

/** Four seconds of soft noise, made here so nothing has to be downloaded. */
function hiss(c: AudioContext) {
  if (noise) return noise
  const n = c.sampleRate * 4
  noise = c.createBuffer(2, n, c.sampleRate)
  for (let ch = 0; ch < 2; ch++) {
    const d = noise.getChannelData(ch)
    let last = 0
    for (let i = 0; i < n; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; d[i] = last * 3.4 }
    for (let i = 0; i < 4000; i++) { const k = i / 4000; d[i] = d[i] * k + d[n - 4000 + i] * (1 - k) } // no click where it loops
  }
  return noise
}

/** Starts, swaps or fades out the sound for focusing. */
export function setAmbient(kind: Ambient) {
  if (playing?.kind === kind || (!playing && kind === 'off')) return
  try {
    const c = audio()
    const t = c.currentTime
    if (playing) {
      const old = playing
      old.out.gain.cancelScheduledValues(t)
      old.out.gain.setValueAtTime(old.out.gain.value, t)
      old.out.gain.linearRampToValueAtTime(0, t + 1.2)
      setTimeout(old.stop, 1400)
      playing = null
    }
    if (kind === 'off') return
    void c.resume()
    const src = c.createBufferSource()
    src.buffer = hiss(c)
    src.loop = true
    const out = c.createGain()
    out.gain.setValueAtTime(0, t)
    out.gain.linearRampToValueAtTime(kind === 'rain' ? 0.5 : kind === 'waves' ? 0.42 : 0.6, t + 1.6)
    out.connect(c.destination)
    const filter = c.createBiquadFilter()
    const extra: AudioScheduledSourceNode[] = []
    if (kind === 'rain') {
      src.playbackRate.value = 1.7
      filter.type = 'highpass'
      filter.frequency.value = 900
      const top = c.createBiquadFilter()
      top.type = 'lowpass'
      top.frequency.value = 7800
      const lift = c.createGain()
      lift.gain.value = 5
      src.connect(filter).connect(top).connect(lift).connect(out)
    } else if (kind === 'waves') {
      filter.type = 'lowpass'
      filter.frequency.value = 620
      const swell = c.createGain()
      swell.gain.value = 0.6
      const slow = c.createOscillator()
      slow.frequency.value = 0.085
      const depth = c.createGain()
      depth.gain.value = 0.45
      slow.connect(depth).connect(swell.gain)
      slow.start()
      extra.push(slow)
      src.connect(filter).connect(swell).connect(out)
    } else {
      filter.type = 'lowpass'
      filter.frequency.value = 210
      src.connect(filter).connect(out)
    }
    src.start()
    playing = { kind, out, stop: () => { for (const n of [src, ...extra]) n.stop(); out.disconnect() } }
  } catch { /* sound is a nicety */ }
}

let quiet = 0
/** A few seconds of a sound, to hear what it is like. */
export function preview(kind: Ambient) {
  clearTimeout(quiet)
  setAmbient(kind)
  if (kind !== 'off') quiet = window.setTimeout(() => setAmbient('off'), 3500)
}
export const keep = () => clearTimeout(quiet)
