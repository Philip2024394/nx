// NEX service worker — minimal, intentionally conservative.
// Scope: application shell + static assets. Network-first for HTML/API.
// Offline fallback only for the app shell; never cache private chat data.

const CACHE = 'nex-shell-v1';
const SHELL = ['/', '/manifest.webmanifest', '/icons/icon-192.svg', '/icons/icon-512.svg'];

self.addEventListener('install', (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never cache API or private endpoints — private chat must never be cached.
  if (url.pathname.startsWith('/api/') || url.pathname.startsWith('/inbox') || url.pathname.startsWith('/me')) {
    return;
  }

  // Network-first for HTML navigations; fall back to cached shell offline.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('/').then((r) => r || new Response('Offline', { status: 503 })))
    );
    return;
  }

  // Cache-first for static icons / manifest.
  event.respondWith(
    caches.match(request).then((hit) =>
      hit || fetch(request).then((resp) => {
        if (resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE).then((c) => c.put(request, copy));
        }
        return resp;
      })
    )
  );
});
