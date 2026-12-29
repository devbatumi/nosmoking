const cacheName = 'nosmoking-shell-v14';
const shell = ['./', './index.html', './styles.css?v=14', './app.js?v=14', './milestones.js', './settings.js?v=14', './companion.js?v=14', './cat-scene.js?v=14', './cat-model.js?v=14', './assets/midnight.webp', './assets/marmalade.webp', './assets/midnight-0.webp', './assets/marmalade-0.webp', './assets/midnight-3.webp', './assets/marmalade-3.webp', './assets/marmalade-0-actions.webp', './assets/marmalade-3-actions.webp', './assets/marmalade-actions.webp', './assets/midnight-0-actions.webp', './assets/midnight-3-actions.webp', './assets/midnight-actions.webp', './assets/purr.wav', './assets/voice-cat.wav', './assets/cursor-rest.webp', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/apple-touch-icon.png'];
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
