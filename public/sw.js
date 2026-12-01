/*
 * StayEg Service Worker — minimal, network-first PWA worker.
 *
 * Strategy:
 *   - Navigation & API requests: network-first, no caching (content must
 *     always be fresh — this app is data-driven).
 *   - Static assets (icons, fonts, images): cache-first with background
 *     refresh (stale-while-revalidate).
 *   - Never caches HTML or API responses, so the preview/deployments stay fresh.
 */

const CACHE = 'stayeg-static-v4';
const STATIC_CACHEABLE = [
  '/icon.svg',
  '/logo.svg',
  '/icon-192.png',
  '/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(STATIC_CACHEABLE)).catch(() => null)
  );
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))
    )
  );
  self.clients.claim();
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // Never touch API calls or cross-route navigations
  if (url.pathname.startsWith('/api/')) return;

  // Static assets: stale-while-revalidate.
  // NOTE: only cache content-hashed build assets. Turbopack dev chunks
  // (unhashed, mutable) are NEVER cached — caching them serves stale code.
  if (
    STATIC_CACHEABLE.includes(url.pathname) ||
    (url.pathname.startsWith('/_next/static/') &&
      !url.pathname.includes('turbopack') &&
      /\-[a-f0-9]{8,}\./.test(url.pathname))
  ) {
    event.respondWith(
      caches.open(CACHE).then(async (cache) => {
        const cached = await cache.match(request);
        const fetchPromise = fetch(request)
          .then((response) => {
            if (response && response.status === 200) {
              cache.put(request, response.clone());
            }
            return response;
          })
          .catch(() => cached || Response.error());
        return cached || fetchPromise;
      })
    );
    return;
  }

  // Everything else (HTML, manifests): network-only — always fresh
});
