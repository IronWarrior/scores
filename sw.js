// Offline cache: app shell + PDF engine. Bump VERSION when you change any app file.
var VERSION = 'v8';
var SHELL = ['./', 'index.html', 'style.css', 'app.js', 'engrave-worker.js', 'manifest.webmanifest', 'icon-180.png', 'icon-512.png'];
var PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/legacy/build/';
var CDN = 'https://cdn.jsdelivr.net/npm/'; // PDF engine + music engraver, cached on first use
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) {
    return c.addAll(SHELL).then(function () {
      return c.addAll([PDFJS + 'pdf.min.js', PDFJS + 'pdf.worker.min.js']).catch(function () {});
    });
  }).then(function () { return self.skipWaiting(); }));
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var u = e.request.url;
  if (u.indexOf(self.registration.scope) !== 0 && u.indexOf(CDN) !== 0) return; // e.g. GitHub API: straight to network
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(function (hit) {
    return hit || fetch(e.request).then(function (res) {
      if (res.ok && e.request.url.indexOf(CDN) === 0) {
        var copy = res.clone();
        caches.open(VERSION).then(function (c) { c.put(e.request, copy); });
      }
      return res;
    });
  }));
});
