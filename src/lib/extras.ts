let ac: AudioContext | null = null
/** A short knock for ticks, two rising notes for a finished timer. */
export function play(kind: 'tick' | 'finish') {
  try {
    ac ??= new AudioContext()
    const notes = kind === 'tick' ? [[520, 0, 0.07]] : [[440, 0, 0.35], [660, 0.18, 0.6]]
    for (const [f, at, len] of notes) {
      const o = ac.createOscillator()
      const g = ac.createGain()
      o.type = 'triangle'
      o.frequency.value = f
      const t = ac.currentTime + at
      g.gain.setValueAtTime(0.12, t)
      g.gain.exponentialRampToValueAtTime(0.0001, t + len)
      o.connect(g).connect(ac.destination)
      o.start(t)
      o.stop(t + len)
    }
  } catch { /* audio is a nicety */ }
}

export function download(name: string, text: string, type: string) {
  const a = document.createElement('a')
  a.href = URL.createObjectURL(new Blob([text], { type }))
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
