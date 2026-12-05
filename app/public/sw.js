// Service worker for the exported web build.
//
// The JS bundle under /_expo/static/js/web/ is content-hashed and changes every export, so there
// is no stable list to precache. Everything except the few fixed paths below is cached at runtime.
//
// Bump CACHE_VERSION whenever this file's caching behaviour changes; `activate` drops every other
// cache, and skipWaiting + clients.claim mean a new build takes effect on the next load rather
// than after every tab is closed.
const CACHE_VERSION = 'quoteworthy-v1';
const PRECACHE = ['/', '/manifest.webmanifest', '/icon.png', '/favicon.ico'];

/**
 * The bundle is content-hashed, so its path is only knowable by reading the shell. Without this
 * the first offline visit renders an empty <div id="root">: the bundle was fetched before the
 * worker took control, so it is in no cache, and by the reload there is no network to get it.
 */
async function precacheShell(cache) {
  const response = await fetch('/', { cache: 'reload' });
  if (!response.ok) return;
  const html = await response.text();
  await cache.put('/', new Response(html, { headers: response.headers }));
  const assets = [...html.matchAll(/(?:src|href)="(\/_expo\/[^"]+)"/g)].map((m) => m[1]);
  await Promise.all(assets.map((path) => cache.add(path).catch(() => undefined)));
}

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE_VERSION).then(async (cache) => {
      // Individually, so one missing file cannot fail the whole install.
      await Promise.all(PRECACHE.filter((path) => path !== '/').map((path) => cache.add(path).catch(() => undefined)));
      await precacheShell(cache).catch(() => undefined);
    }),
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== CACHE_VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  // The API is a different origin (:8787), so this already excludes it; the pathname check just
  // makes the intent explicit. Estimates are never served from cache.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api')) return;

  // SPA navigations: prefer the network so a new build is picked up, fall back to the cached shell.
  if (request.mode === 'navigate') {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_VERSION).then((cache) => cache.put('/', copy));
          return response;
        })
        .catch(() => caches.match('/').then((cached) => cached ?? Response.error())),
    );
    return;
  }

  // Everything else: serve what we have and refresh it in the background.
  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          if (response.ok) {
            const copy = response.clone();
            caches.open(CACHE_VERSION).then((cache) => cache.put(request, copy));
          }
          return response;
        })
        .catch(() => cached ?? Response.error());
      return cached ?? network;
    }),
  );
});
