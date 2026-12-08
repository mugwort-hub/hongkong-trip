const VERSION = 'hk-pocket-v1.2.0';
const ASSETS = ['.','index.html','styles.css','app.js','model.js','brief.js','d3.min.js','demo-trip.json','manifest.webmanifest','icon.svg','icon-192.png','icon-512.png','apple-touch-icon.png'];
const absolute = name => new URL(name, self.registration.scope).href;
self.addEventListener('install', event => { event.waitUntil(caches.open(VERSION).then(cache => cache.addAll(ASSETS.map(name=>new Request(absolute(name),{cache:'reload'})))).then(() => self.skipWaiting())); });
self.addEventListener('activate', event => { event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('hk-pocket-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET' || new URL(event.request.url).origin !== self.location.origin) return;
  event.respondWith(caches.open(VERSION).then(async cache => {
    const cached = await cache.match(event.request, {ignoreSearch:true});
    if (cached) return cached;
    try { return await fetch(event.request); } catch (error) {
      if (event.request.mode === 'navigate') return cache.match(absolute('index.html'));
      throw error;
    }
  }));
});
self.addEventListener('message', event => {
  if (!['PREPARE_OFFLINE','OFFLINE_STATUS'].includes(event.data?.type)) return;
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    if (event.data.type === 'PREPARE_OFFLINE') await cache.addAll(ASSETS.map(absolute));
    const saved = await Promise.all(ASSETS.map(name => cache.match(absolute(name))));
    event.ports[0]?.postMessage({ok:saved.every(Boolean),count:saved.filter(Boolean).length,total:ASSETS.length,version:VERSION});
  })().catch(() => event.ports[0]?.postMessage({ok:false})));
});
