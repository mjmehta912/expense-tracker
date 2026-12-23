// Opens offline: pages are network first, hashed assets cache first. Data offline is handled by Firestore.
const C = 'khata-1';
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.startsWith('/__/')) return;
  const keep = (k, r) => { if (r.ok) { const c = r.clone(); caches.open(C).then(x => x.put(k, c)); } return r; };
  if (e.request.mode === 'navigate') e.respondWith(fetch(e.request).then(r => keep('/', r)).catch(() => caches.match('/')));
  else if (u.pathname.startsWith('/assets/')) e.respondWith(caches.match(e.request).then(h => h || fetch(e.request).then(r => keep(e.request, r))));
});
