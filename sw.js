/* Oshxona — service worker: офлайн-кэш оболочки приложения */
'use strict';
const CACHE = 'oshxona-v11';
const ASSETS = [
  './',
  './index.html',
  './core.js?v=8',
  './views.js?v=7',
  './scanner.js?v=4',
  './vendor/qrcode.min.js?v=3',
  './vendor/jsQR.js?v=3',
  './vendor/supabase.min.js?v=1',
  './manifest.webmanifest',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './icons/favicon-64.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;
  const apiPath = new URL('api/', self.registration.scope).pathname;
  if (e.request.method !== 'GET' || url.pathname.startsWith(apiPath) || url.pathname.startsWith('/api/')) return;
  // сеть с откатом в кэш, кэш обновляется в фоне
  e.respondWith(
    fetch(e.request)
      .then(res => {
        if (res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then(c => c.put(e.request, copy));
        }
        return res;
      })
      .catch(() => caches.match(e.request).then(r => r || caches.match(new URL('./', self.registration.scope))))
  );
});
