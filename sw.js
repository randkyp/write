// Network-first service worker: online loads always get fresh files (and
// refresh the cache); offline loads fall back to the cache. No version
// numbers to bump: pushing to GitHub Pages is enough to ship an update.
//
// Paths are relative to this file, so the scope is whatever sub-path the
// site is served from (e.g. /<repo>/ on GitHub Pages).

const CACHE = 'write';
const ASSETS = [
  './',
  'index.html',
  'style.css',
  'app.js',
  'link.js',
  'lines.js',
  'file.js',
  'idb.js',
  'manifest.webmanifest',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png',
  'fonts/source-sans-3-latin.woff2',
  'fonts/source-sans-3-latin-ext.woff2',
];

// How long to wait for the network before serving a cached copy.
const NETWORK_TIMEOUT_MS = 3000;

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      // Cache what we can; one missing file shouldn't block installation.
      Promise.all(ASSETS.map((url) => cache.add(new Request(url, { cache: 'no-cache' })).catch(() => {}))),
    ),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET' || new URL(request.url).origin !== location.origin) return;
  event.respondWith(networkFirst(request));
});

async function networkFirst(request) {
  const cache = await caches.open(CACHE);
  // 'no-cache' revalidates with the server, so GitHub Pages' 10-minute
  // HTTP cache can't hand us a stale file while we're online.
  const network = fetch(request, { cache: 'no-cache' }).then((response) => {
    if (response.ok) cache.put(request, response.clone());
    return response;
  });
  const cached = await cache.match(request, { ignoreSearch: true });
  if (!cached) return network;
  const timeout = new Promise((resolve) => setTimeout(() => resolve(cached), NETWORK_TIMEOUT_MS));
  return Promise.race([network.catch(() => cached), timeout]);
}
