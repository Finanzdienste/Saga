/*
 * Service Worker: Das Spiel startet auch ohne Netz.
 *
 *   Das Spiel (SHELL)      Seite wie Code nur aus dem Vorrat dieser Fassung;
 *                          vom Netz nur, wenn der Vorrat weg ist.
 *   Andere Adressen hier   erst Netz, ohne Netz das Spiel.
 *
 * Seite und Code kommen damit immer aus derselben Fassung, und das Spiel geht
 * auch bei schlechtem Netz sofort auf. Bis s8 galt „erst Netz“ für jede Datei
 * einzeln: Brach das Netz mitten in einem Update weg, lief die neue Seite mit
 * dem alten Code (README „Seite und Code aus einer Fassung“).
 *
 * Eine neue Fassung holt der Browser von selbst: Der neue Worker füllt im
 * Hintergrund seinen Vorrat und übernimmt, dann lädt das Spiel einmal neu –
 * nur beim Laden oder im Titel, nie mitten im Spiel (js/main.js).
 *
 * Unter finanzdienste.github.io liegen auch die Vorräte von Tobis anderen Apps.
 * Dieser Worker räumt nur weg, was mit „saga-“ beginnt; bis s8 löschte er alle,
 * und die anderen Apps gingen danach ohne Netz nicht mehr auf.
 *
 * Der Spielstand liegt in localStorage und bleibt bei Updates erhalten.
 *
 * VERSION zusammen mit FASSUNG in js/main.js und der Fassung oben in index.html
 * hochzählen (s1 ↔ 1, s2 ↔ 2, …; tests/spiel.test.mjs vergleicht alle drei).
 */

const VERSION = 's9';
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

const GEHOERT_DAZU = new Set(SHELL.map((url) => new URL(url, self.location).href));
// Hier steht die Fassung drin; daran erkennt fuellen(), dass alles aus derselben Auslieferung ist
const KENNUNG = { './': `'${VERSION}'`, './index.html': `'${VERSION}'`, './js/main.js': `FASSUNG = ${VERSION.slice(1)};` };

// Am Zwischenspeicher des Browsers vorbei: GitHub Pages gibt zehn Minuten Haltbarkeit
const frisch = (was) => fetch(new Request(was, { cache: 'reload' }));
const gut = (res) => res && res.ok && !res.redirected && res.type === 'basic';

/*
 * Erst alles holen und prüfen, dann ablegen: Ein Vorrat ist ganz da oder gar
 * nicht. Fehlt eine Datei oder läuft die Auslieferung noch, bleibt der alte
 * Worker, und der Browser versucht es beim nächsten Öffnen wieder. Jede Datei
 * wird gleich ganz gelesen – eine ungelesene Antwort hält ihre Verbindung fest,
 * und über HTTP/1.1 hat der Browser nur sechs je Server.
 */
async function fuellen() {
  const dateien = await Promise.all(SHELL.map(async (url) => {
    const res = await frisch(url);
    if (!gut(res)) throw new Error(`${url}: ${res ? res.status : 'keine Antwort'}`);
    return { url, art: res.headers.get('content-type') || '', inhalt: await res.arrayBuffer() };
  }));
  for (const [url, fassung] of Object.entries(KENNUNG)) {
    if (!new TextDecoder().decode(dateien.find((d) => d.url === url).inhalt).includes(fassung)) throw new Error('zwei Fassungen gemischt');
  }
  const schonDa = await caches.has(CACHE);
  const cache = await caches.open(CACHE);
  try {
    await Promise.all(dateien.map((d) => cache.put(d.url, new Response(d.inhalt, { headers: { 'content-type': d.art } }))));
  } catch (e) {
    if (!schonDa) await caches.delete(CACHE);
    throw e;
  }
}

// Nie auf Verdacht öffnen: caches.open() legte einen weggeräumten Vorrat leer wieder an
const imVorrat = (was) => caches.has(CACHE)
  .then((da) => (da ? caches.open(CACHE).then((c) => c.match(was, { ignoreSearch: true })) : undefined));

self.addEventListener('install', (e) => {
  e.waitUntil(fuellen().then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      // Nur die eigenen alten Fassungen, nie die Vorräte der anderen Apps
      .then((namen) => Promise.all(namen.filter((n) => n.startsWith('saga-') && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const anfrage = e.request;
  if (anfrage.method !== 'GET') return;
  const url = new URL(anfrage.url);
  // Supabase und alles andere außerhalb dieses Ordners fasst der Worker nicht an
  if (url.origin !== self.location.origin || !url.pathname.startsWith(new URL('./', self.location).pathname)) return;

  const seite = anfrage.mode === 'navigate';
  const stueck = url.origin + url.pathname;

  // Bei einem Seitenaufruf ist gleich, was hinter ? steht; wer eine Datei mit ? holt, will sie frisch
  if (GEHOERT_DAZU.has(stueck) && (seite || !url.search)) {
    e.respondWith(imVorrat(stueck).then((hit) => hit || frisch(anfrage).then((res) => {
      // Fehlt die Seite, ist der Vorrat weg (der Browser brauchte Platz) oder leer wieder da: neu füllen
      if (seite && gut(res)) e.waitUntil(fuellen().catch(() => null));
      return res;
    })));
    return;
  }
  if (seite) e.respondWith(fetch(anfrage).catch(() => imVorrat('./index.html').then((hit) => hit || Response.error())));
});
