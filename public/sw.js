// Pages come from the network first; hashed assets never change, so cache wins.
const CACHE = 'calpal-1'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()))
self.addEventListener('fetch', (e) => {
  const { request } = e
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return
  const save = (res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(request, copy)) }
    return res
  }
  e.respondWith(
    request.url.includes('/assets/')
      ? caches.match(request).then((hit) => hit || fetch(request).then(save))
      : fetch(request).then(save).catch(() => caches.match(request).then((hit) => hit || caches.match('/'))),
  )
})
