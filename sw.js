/* App shell network-first, fallback offline; nessun dato Firestore in CacheStorage. */

const CACHE_NAME = 'jetprogram-cache-v125';

const PRECACHE_URLS = [
  './',
  './index.html',
  './atleta.html',
  './sessione.html',
  './sessioni.html',
  './squadre.html',
  './grafici.html',
  './radar.html',
  './confronto.html',
  './login.html',
  './sincronizza-jet.html',
  './sincronizza-anagrafiche.html',
  './pdf-multiplo.html',
  './manifest.webmanifest',
  './css/style.css',
  './js/utils.js',
  './js/archive-utils.js',
  './js/auth.js',
  './js/firebase-config.js',
  './js/db.js',
  './js/esercizi-config.js',
  './js/jet-normalizer.js',
  './js/jet-ui-compat.js',
  './js/radar-config.js',
  './js/charts.js',
  './js/pdf-export.js',
  './js/page-home.js',
  './js/page-atleta.js',
  './js/visionlab-classification.mjs',
  './js/visionlab-library-view.mjs',
  './js/visionlab-library-page.mjs',
  './js/visionlab-session-archive.mjs',
  './js/visionlab-session-archive-page.mjs',
  './js/visionlab-angular-contract.mjs',
  './js/visionlab-angular-archive.mjs',
  './js/visionlab-angular-archive-page.mjs',
  './js/neurovision-testvisivi-contract.mjs',
  './js/neurovision-device.mjs',
  './js/page-sessione.js',
  './js/page-elenco-sessioni.js',
  './js/page-squadre.js',
  './js/page-grafici.js',
  './js/page-radar.js',
  './js/page-confronto.js',
  './js/page-login.js',
  './js/page-sincronizza-jet.js',
  './js/page-sincronizza-anagrafiche.js',
  './js/page-pdf-multiplo.js',
  './vendor/chart.umd.js',
  './vendor/jspdf.umd.min.js',
  './vendor/firebase/firebase-app-compat.js',
  './vendor/firebase/firebase-auth-compat.js',
  './vendor/firebase/firebase-firestore-compat.js',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/icon-maskable-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('jetprogram-cache-') && k !== CACHE_NAME).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin) return;
  const shellUrl = new URL(url.pathname, self.location.origin).href;
  if (!PRECACHE_URLS.some((path) => new URL(path, self.registration.scope).href === shellUrl)) return;

  event.respondWith(
    caches.match(shellUrl).then((cached) => {
      const networkFetch = fetch(event.request)
        .then(async (response) => {
          if (response && response.status === 200 && response.type === 'basic') {
            const clone = response.clone();
            const cache = await caches.open(CACHE_NAME);
            await cache.put(shellUrl, clone);
          }
          return response.ok ? response : (cached || response);
        })
        .catch(() => cached || Response.error());
      return networkFetch;
    })
  );
});
