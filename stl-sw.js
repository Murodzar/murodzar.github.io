const CACHE = 'stl-viewer-v2';
const ASSETS = [
  '/stl-viewer.html',
  '/stl-manifest.json',
  'https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js'
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)));
  self.skipWaiting();
});

// Faqat o'zining eski keshlarini o'chiradi (admin panel keshiga tegmaydi)
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(
    keys.filter(k => k.startsWith('stl-viewer-') && k !== CACHE).map(k => caches.delete(k))
  )));
  self.clients.claim();
});

// Avval internet (yangilanish darhol ko'rinadi), internet yo'q bo'lsa — kesh
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  e.respondWith(
    fetch(e.request).then(res => {
      if (res.ok && ASSETS.some(a => e.request.url.endsWith(a.replace(/^\//, '')))) {
        const clone = res.clone();
        caches.open(CACHE).then(c => c.put(e.request, clone));
      }
      return res;
    }).catch(() => caches.match(e.request))
  );
});
