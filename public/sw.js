// Pages come from the network first; hashed assets never change, so cache wins.
const CACHE = 'calpal-2'
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (e) => e.waitUntil(
  caches.keys().then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n)))).then(() => self.clients.claim()),
))
self.addEventListener('fetch', (e) => {
  const { request } = e
  const url = new URL(request.url)
  // Account data and shared links are never kept here.
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.startsWith('/api/') || url.pathname.startsWith('/s/')) return
  const save = (res) => {
    if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(request, copy)) }
    return res
  }
  e.respondWith(
    url.pathname.startsWith('/assets/')
      ? caches.match(request, { ignoreVary: true }).then((hit) => hit || fetch(request).then(save))
      : fetch(request).then(save).catch(() => caches.match(request).then((hit) => hit || caches.match('/'))),
  )
})

self.addEventListener('push', (e) => {
  const d = e.data?.json() ?? {}
  e.waitUntil(self.registration.showNotification(d.title ?? 'CalPal', {
    body: d.body, tag: d.tag, icon: '/icon-192.png', badge: '/badge.png', data: { url: d.url ?? '/' },
  }))
})
self.addEventListener('notificationclick', (e) => {
  e.notification.close()
  const url = new URL(e.notification.data?.url ?? '/', location.origin).href
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(async (open) => {
    const mine = open.find((c) => !new URL(c.url).pathname.startsWith('/s/'))
    if (!mine) return self.clients.openWindow(url)
    await mine.focus()
    mine.postMessage({ go: new URL(url).hash })
  }))
})
