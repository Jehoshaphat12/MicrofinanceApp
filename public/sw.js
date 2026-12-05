/* No-op service worker — satisfies the /sw.js registration in main.jsx
   without caching anything (the app has no offline features). */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
// Intentionally no "fetch" handler: the network always goes to the server.
