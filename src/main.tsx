import { createRoot } from 'react-dom/client'
import '@fontsource-variable/archivo/wdth.css'
import '@fontsource-variable/martian-mono/wdth.css'
import './styles.css'
import { App } from './App'

createRoot(document.getElementById('root')!).render(<App />)

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  const first = !navigator.serviceWorker.controller
  void navigator.serviceWorker.register('/sw.js')
  // The first visit loads before the worker exists, so ask for everything again through it to have it offline.
  // The fonts are often still on their way at that point, so wait for them.
  if (first) navigator.serviceWorker.addEventListener('controllerchange', async () => {
    await document.fonts.ready
    const loaded = performance.getEntriesByType('resource').map((r) => new URL(r.name)).filter((u) => u.origin === location.origin && !u.pathname.startsWith('/api/'))
    for (const u of ['/', ...loaded.map((u) => u.pathname)]) fetch(u).catch(() => {})
  }, { once: true })
}
