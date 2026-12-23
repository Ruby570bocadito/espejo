// Keeps a copy of the app on the phone, so that it opens without a connection. The pages
// come from the network first: a company that updates its server updates every phone.
// Nothing under /api/ is ever kept.

const KEPT = 'espejo-4';
const FILES = [
  './', 'app.css', 'app.js', 'book.js', 'call.js', 'ending.js', 'lessons.js', 'phone.js', 'screen.js', 'session.js', 'sound.js', 'start.js', 'tabs.js',
  'manifest.webmanifest', 'icon-192.png', '../base.css', '../icon.svg', '../fonts/geologica.woff2',
  '../engine/find.js', '../engine/graph.js', '../engine/page.js', '../engine/pages.js', '../engine/practice.js', '../engine/vault.js', '../engine/wall.js',
  '../learn/more.js', '../learn/own.js', '../learn/scenes.js', '../learn/words.js', '../ui/dom.js', '../ui/link.js', '../ui/mirror.js', '../ui/parts.css', '../ui/person.js',
];

addEventListener('install', (event) => {
  event.waitUntil(caches.open(KEPT).then((cache) => cache.addAll(FILES)).then(() => skipWaiting()));
});
addEventListener('activate', (event) => {
  event.waitUntil(caches.keys().then((all) => Promise.all(all.filter((name) => name !== KEPT).map((name) => caches.delete(name)))).then(() => clients.claim()));
});

addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== location.origin || url.pathname.includes('/api/')) return;
  event.respondWith((async () => {
    const cache = await caches.open(KEPT);
    try {
      const fresh = await fetch(request, { signal: AbortSignal.timeout(4000) });
      if (fresh.ok) await cache.put(request, fresh.clone());
      return fresh;
    } catch {
      return (await cache.match(request, { ignoreSearch: true })) ?? Response.error();
    }
  })());
});
