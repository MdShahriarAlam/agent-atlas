// Offline support: serve from cache first, refresh the cache in the background (stale-while-revalidate).
// Bump CACHE when the cached shell should be discarded wholesale.
const CACHE = 'ai-agents-v7';
const CORE = ['./', 'index.html', 'styles.css', 'app.js', 'icons.js', 'figs.js', 'reader.js', 'vars.js', 'calc.js', 'labs.js', 'features.js', 'notes/manifest.js', 'lessons/index.js', 'manifest.webmanifest', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE))); self.skipWaiting(); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async c => {
    const hit = await c.match(req, { ignoreSearch: true });
    const net = fetch(req).then(r => { if (r.ok) c.put(req, r.clone()); return r; }).catch(() => hit || Response.error());
    if (hit) { e.waitUntil(net.catch(() => {})); return hit; }
    return net;
  }));
});
