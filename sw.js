const cacheName = 'nosmoking-shell-v10';
const shell = ['./', './index.html', './styles.css?v=10', './app.js?v=10', './milestones.js', './settings.js?v=10', './companion.js?v=10', './cat-scene.js?v=10', './cat-model.js?v=10', './assets/cat-atlas.png', './assets/cat-motion.png', './assets/cat-recovery.png', './assets/cat-walk.png', './assets/cat-run.png', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
const shellUrls = new Set(shell.map(path => new URL(path, self.registration.scope).href));

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    await cache.addAll([...shellUrls].map(url => new Request(url, { cache: 'reload' })));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(key => key.startsWith('nosmoking-shell-') && key !== cacheName).map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || !url.href.startsWith(self.registration.scope)) return;
  if (request.mode !== 'navigate' && !shellUrls.has(url.href)) return;

  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    try {
      return await fetch(request, request.mode === 'navigate' ? { cache: 'no-cache' } : undefined);
    } catch (error) {
      const match = await cache.match(request.mode === 'navigate' ? './' : request);
      if (match) return match;
      throw error;
    }
  })());
});
