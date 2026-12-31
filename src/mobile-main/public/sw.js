/* global self, URL, fetch, caches, Response */
// The web app's offline cache (only registered in a browser, never in the Android or iPhone app).
// Network first, so a new version shows as soon as it is published; the cached copy opens Paroh offline.
// It caches only Paroh's own files. The journal itself lives in the browser's IndexedDB, not here.
const CACHE = 'paroh-web';

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => event.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET' || new URL(request.url).origin !== self.location.origin) return;
  event.respondWith(
    fetch(request)
      .then((response) => {
        if (response.ok) {
          const copy = response.clone();
          event.waitUntil(caches.open(CACHE).then((cache) => cache.put(request, copy)));
        }
        return response;
      })
      .catch(() => caches.match(request).then((cached) => cached ?? Response.error())),
  );
});
