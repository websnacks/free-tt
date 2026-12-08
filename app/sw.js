// Offline support: serve from cache, refresh the cache in the background.
// Bump CACHE on every release: the new worker downloads everything fresh and the page reloads into it.
const CACHE = 'learn-earn-v7';
const FILES = [
  './',
  './index.html',
  './style.css',
  './app.js',
  './help.js',
  './manifest.webmanifest',
  './icons/icon.svg',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-512-maskable.png',
  './tests/age-7-8/check-1.json',
  './tests/age-7-8/check-2.json',
  './tests/age-7-8/division-1.json',
  './tests/age-7-8/division-2.json',
  './tests/age-7-8/index.json',
  './tests/age-7-8/missing-number-1.json',
  './tests/age-7-8/missing-number-2.json',
  './tests/age-7-8/multiplication-1.json',
  './tests/age-7-8/multiplication-2.json',
  './tests/age-9-10/baseline.json',
  './tests/age-9-10/check-1.json',
  './tests/age-9-10/check-2.json',
  './tests/age-9-10/division-1.json',
  './tests/age-9-10/index.json',
  './tests/age-9-10/missing-number-1.json',
  './tests/age-9-10/multiplication-1.json',
  './tests/age-9-10/multiplication-2.json',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (cache) => {
      const cached = await cache.match(e.request, { ignoreSearch: true });
      const fresh = fetch(e.request.url, { cache: 'no-cache' })
        .then((res) => { if (res.ok) cache.put(e.request, res.clone()); return res; })
        .catch(() => cached);
      return cached || fresh;
    })
  );
});
