import { useSyncExternalStore } from 'react'

export function useWide(px: number) {
  const q = `(min-width: ${px}px)`
  return useSyncExternalStore(
    (cb) => { const m = matchMedia(q); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb) },
    () => matchMedia(q).matches,
  )
}
