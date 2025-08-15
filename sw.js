
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open('snore-v1').then(cache => cache.addAll([
    './', './index.html', './app.js', './manifest.json', './alarm.mp3'
  ])));
});
self.addEventListener('fetch', (e) => {
  e.respondWith(caches.match(e.request).then(res => res || fetch(e.request)));
});
