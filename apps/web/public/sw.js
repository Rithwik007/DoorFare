// DoorFare service worker: keeps the app shell available offline. Same-origin only.
// API calls are never cached here; the last plan is saved by the page itself (saved.ts).
const CACHE = 'doorfare-shell-v2';
// Precache the page and every file the build lists in precache.json (scripts, styles, fonts, lazy
// chunks), so a cold reopen with no network works right after the first visit. Before v2 only the
// page was stored and an offline reopen came up blank.
self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(async c => {
    const files = await (await fetch('./precache.json', {cache:'no-store'})).json();
    await c.addAll(['./index.html', './manifest.webmanifest', './icon.svg', ...files]);
  }).then(() => self.skipWaiting()));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return;
  if (event.request.mode === 'navigate') {
    // Network first for the page, cached copy when offline.
    event.respondWith(fetch(event.request).then(r => {
      // Keep only a good page: a host's error page must never replace the offline copy.
      if (r.ok && (r.headers.get('content-type') || '').includes('text/html')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
      return r.status >= 500 ? caches.match('./index.html').then(hit => hit || r) : r;
    })
      .catch(() => caches.match('./index.html').then(hit => hit || Response.error())));
    return;
  }
  // Hashed assets never change: cache first, then network.
  event.respondWith(caches.match(event.request).then(hit => hit || fetch(event.request).then(r => {
    // A web page answered for a script or style means that file is gone: never keep it.
    if (r.ok && !(r.headers.get('content-type') || '').includes('text/html')) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(event.request, copy)); }
    return r;
  })));
});
