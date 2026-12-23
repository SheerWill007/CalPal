let ac: AudioContext | null = null
type Note = [freq: number, at: number, len: number, loud: number, shape: OscillatorType]
const SOUNDS: Record<'tick' | 'land' | 'finish', Note[]> = {
  tick: [[620, 0, 0.06, 0.1, 'triangle'], [930, 0.045, 0.09, 0.07, 'triangle']],
  // a storey settling: something heavy, then a little ring of steel
  land: [[92, 0, 0.24, 0.3, 'sine'], [61, 0.02, 0.3, 0.24, 'sine'], [1180, 0.05, 0.22, 0.018, 'triangle'], [1765, 0.05, 0.16, 0.01, 'triangle']],
  finish: [[392, 0, 0.5, 0.1, 'triangle'], [494, 0.13, 0.5, 0.1, 'triangle'], [587, 0.26, 0.5, 0.1, 'triangle'], [784, 0.39, 0.9, 0.1, 'triangle']],
}
export const audio = () => (ac ??= new AudioContext())
export function play(kind: keyof typeof SOUNDS) {
  try {
    const c = audio()
    for (const [f, at, len, loud, shape] of SOUNDS[kind]) {
      const o = c.createOscillator()
      const g = c.createGain()
      o.type = shape
      o.frequency.value = f
      const t = c.currentTime + at
      g.gain.setValueAtTime(loud, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      o.connect(g).connect(c.destination)
      o.start(t)
      o.stop(t + len)
    }
  } catch { /* sound is a nicety */ }
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
