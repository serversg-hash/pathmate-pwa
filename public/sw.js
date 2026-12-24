// PathMate service worker — offline shell (app UI + logo + map engine cache).
const CACHE = 'pathmate-v2';
const SHELL = [
  '/',
  '/manifest.webmanifest',
  '/logo.png',
  '/logo-pin.png',
  '/legacy/ui-body.html',
  '/legacy/ui.js',
  '/legacy/web-bridge.js',
  '/legacy/web-overrides.js',
  '/legacy/map-engine.js',
  '/legacy/maplibre-gl.js',
  '/legacy/maplibre-gl.css',
  '/legacy/mqtt.min.js',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  // API aur live data hamesha network se — purani location kabhi cache se nahi.
  if (url.pathname.startsWith('/api/')) return;
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request)
      .then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(e.request).then((hit) => hit || caches.match('/')))
  );
});
