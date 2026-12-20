// JW Notas — service worker: permite abrir la app sin internet.
// Siempre intenta traer la versión más nueva del servidor; si no hay conexión, usa la guardada.
const CACHE = 'jwnotas-1.4.0';
const SHELL = ['./', 'index.html', 'app.css?v=1.4.0', 'app.js?v=1.4.0', 'manifest.webmanifest?v=1.4.0', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;
  if (url.pathname.endsWith('api.php') || url.pathname.endsWith('version.json') || url.pathname.endsWith('.php')) return; // nunca se guardan
  const key = req.mode === 'navigate' ? 'index.html' : req;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), 5000);
      const fresh = await fetch(req, { cache: req.mode === 'navigate' || /\.(html|json)$|\/$/.test(url.pathname) ? 'no-store' : 'no-cache', signal: ctl.signal }); clearTimeout(t);
      if (fresh.ok) cache.put(key, fresh.clone());
      return fresh;
    } catch (err) {
      const hit = await cache.match(key, { ignoreSearch: true });
      return hit || new Response('Sin conexión', { status: 503 });
    }
  })());
});
