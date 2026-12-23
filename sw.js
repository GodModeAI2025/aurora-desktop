// Deliberately cache only the explicitly versioned shell in our registration scope.
const prefix = 'aurora-desktop-v1-',
  key = prefix + 'b997acb32a638d76';
const files = ['index.html', 'manifest.webmanifest', 'assets/icon-192.png', 'assets/icon-512.png'].map(
  (x) => new URL(x, self.registration.scope).href,
);
self.addEventListener('install', (e) =>
  e.waitUntil(
    (async () => {
      const storage = await caches.open(key);
      await storage.addAll(files.map((u) => new Request(u, { cache: 'reload' })));
      await self.skipWaiting();
    })(),
  ),
);
self.addEventListener('activate', (e) =>
  e.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((k) => k !== key && k.startsWith(prefix)).map((k) => caches.delete(k)));
      await self.clients.claim();
    })(),
  ),
);
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  url.search = '';
  url.hash = '';
  const href = url.href === self.registration.scope ? files[0] : url.href;
  if (!files.includes(href)) return;
  e.respondWith(
    (async () => {
      const store = await caches.open(key);
      try {
        const response = await fetch(e.request);
        if (response.ok) return response;
        return (await store.match(href)) || response;
      } catch {
        return (await store.match(href)) || Response.error();
      }
    })(),
  );
});
