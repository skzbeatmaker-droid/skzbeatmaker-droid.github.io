// P90D Service Worker — cache de l'app pour un usage 100 % hors-ligne
const CACHE = 'p90d-v14';
const ASSETS = [
  './',
  './index.html',
  './manifest.json',
  './config.js',
  './vendor/three.module.min.js',
  './vendor/body.bin?v=11',
  './human3d.js?v=14',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Navigation : réseau d'abord (pour recevoir les mises à jour), cache en secours.
// Fichiers statiques : cache d'abord.
self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put('./index.html', copy)); return res; })
        .catch(() => caches.match('./index.html'))
    );
    return;
  }
  // config.js : réseau d'abord (pour prendre en compte une nouvelle configuration)
  if (/\/(config|human3d)\.js$/.test(new URL(req.url).pathname)) {
    e.respondWith(fetch(req, { cache: 'no-store' }).then((res) => { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); return res; }).catch(() => caches.match(req)));
    return;
  }
  const host = new URL(req.url).hostname;
  const isFont = host === 'fonts.googleapis.com' || host === 'fonts.gstatic.com';
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if ((res.ok || res.type === 'opaque') && (isFont || new URL(req.url).origin === location.origin)) {
        const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy));
      }
      return res;
    }))
  );
});
