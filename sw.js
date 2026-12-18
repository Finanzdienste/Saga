/*
 * Service Worker: Das Spiel startet auch ohne Netz.
 *
 * Erst Netz, dann Zwischenspeicher: Mit Empfang kommt immer die neueste
 * Fassung, ohne Empfang die zuletzt geladene. So kommen Updates von selbst an.
 * Der Spielstand liegt in localStorage und bleibt bei Updates erhalten.
 *
 * VERSION zusammen mit FASSUNG in js/main.js hochzählen (s1 ↔ 1, s2 ↔ 2, …).
 */

const VERSION = 's8';
const CACHE = `saga-${VERSION}`;

const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon.svg',
  './icon-192.png',
  './icon-512.png',
  './icon-maskable-512.png',
  './apple-touch-icon.png',
  './js/main.js',
  './js/sync.js', './js/intro.js', './js/post.js', './js/natur.js',
  './js/world.js',
  './js/models.js',
  './js/entities.js',
  './js/quests.js',
  './js/fx.js',
  './js/audio.js',
  './js/util.js',
  './js/touch.js',
  './vendor/three.module.js',
  './vendor/three.core.js',
  './fonts/cinzel.woff2',
  './fonts/alegreya-sans-400.woff2',
  './fonts/alegreya-sans-500.woff2',
  './fonts/alegreya-sans-700.woff2',
  './fonts/alegreya-sans-800.woff2',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((namen) => Promise.all(namen.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const anfrage = e.request;
  if (anfrage.method !== 'GET') return;
  if (new URL(anfrage.url).origin !== self.location.origin) return;

  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const antwort = await fetch(anfrage);
      if (antwort.ok) cache.put(anfrage, antwort.clone());
      return antwort;
    } catch {
      const alt = await cache.match(anfrage, { ignoreSearch: true });
      if (alt) return alt;
      if (anfrage.mode === 'navigate') {
        const start = await cache.match('./index.html');
        if (start) return start;
      }
      throw new Error('offline');
    }
  })());
});
