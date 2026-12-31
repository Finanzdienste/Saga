/*
 * Eine neue Fassung kommt auf Geräte, die schon eine haben – mit echtem Service Worker.
 *
 * Das Spiel liegt dafür in einem eigenen Ordner, und dort werden Dateien ausgetauscht wie bei einer Auslieferung.
 * Damit eine Mischung auffällt, heißt in jeder Probefassung ein Knopf anders, den der Code beim Start braucht – in
 * der Seite und im Code. Ein frischer Browser zeigt solche Fehler nie; es braucht einen, der schon eine Fassung hat.
 *
 * Der Browser startet ohne Weg nach draußen (host-resolver-rules): Hier läuft das echte Spiel mit echtem Worker, und
 * es gleicht Spielstände von selbst mit Tobis Supabase ab.
 */
import { afterEach, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { starteStatisch } from './statisch.mjs';

const WURZEL = fileURLToPath(new URL('..', import.meta.url));
const TEILE = ['index.html', 'sw.js', 'manifest.webmanifest', 'js', 'vendor', 'fonts', 'icon.svg', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const JETZT = Number(readFileSync(join(WURZEL, 'sw.js'), 'utf8').match(/const VERSION = 's(\d+)'/)[1]);
const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'];
const STAND = { v: 1, name: 'Probeheldin', look: { hair: 'kastanie', skin: '#f3d3bd', style: 'locken' }, ch: 1, qi: 1, ruhm: 10, chRuhm: 10, runes: [], stats: { kills: 0, time: 60, deaths: 0 }, done: false, gen: 5000, diff: 'normal' };

let browser, offeneStelle;
beforeEach(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ARGS });
  const k = await browser.newContext(), s = await k.newPage();
  const offen = await s.goto('https://github.com/').then(() => true, () => false);
  await k.close();
  if (offen) throw new Error('Diese Tests dürfen nicht ins Netz');
});
// Auch nach einem roten Test aufräumen: Ein offener Server hielte sonst den ganzen Lauf fest
afterEach(async () => { await browser?.close(); await offeneStelle?.ende(); offeneStelle = null; });

// Der Worker bis Version 8: jede Datei für sich erst vom Netz, und was kommt, gleich in den Vorrat
const ALTER_WORKER = (n) => `const CACHE = 'saga-s${n}';
const SHELL = __SHELL__;
self.addEventListener('install', (e) => { e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(self.clients.claim()); });
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== self.location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try { const r = await fetch(e.request); if (r.ok) cache.put(e.request, r.clone()); return r; } catch { return (await cache.match(e.request, { ignoreSearch: true })) || Response.error(); }
  })());
});`;

/** Ein Ordner mit eigenem Server, in den Fassungen ausgeliefert werden. */
async function stelle() {
  const ort = mkdtempSync(join(tmpdir(), 'saga-update-'));
  const lage = { wurzel: ort, haltbar: 0, netz: null };
  const server = await starteStatisch(0, lage);
  const aendere = (datei, wie) => {
    const vorher = readFileSync(join(ort, datei), 'utf8'), neu = wie(vorher);
    assert.notEqual(neu, vorher, `${datei}: nichts zu ändern – passt der Test noch zum Spiel?`);
    writeFileSync(join(ort, datei), neu);
  };
  offeneStelle = {
    url: `${server.url}/`, lage, aendere,
    /** nur: Nur diese Dateien kommen an. altBauart: Worker und Seite wie bis Version 8. */
    liefere(n, { nur = null, altBauart = false } = {}) {
      for (const t of nur || TEILE) cpSync(join(WURZEL, t), join(ort, t), { recursive: true });
      const dabei = (d) => !nur || nur.includes(d);
      if (n !== JETZT) {
        if (dabei('sw.js')) aendere('sw.js', (t) => t.replaceAll(`'s${JETZT}'`, `'s${n}'`));
        if (dabei('js/main.js') || !nur) aendere('js/main.js', (t) => t.replace(`FASSUNG = ${JETZT};`, `FASSUNG = ${n};`).replaceAll('#bNew\'', `#bNew-${n}'`));
        if (dabei('index.html')) aendere('index.html', (t) => t.replaceAll(`'s${JETZT}'`, `'s${n}'`).replace('id="bNew"', `id="bNew-${n}"`));
      }
      if (!altBauart) return;
      const shell = readFileSync(join(ort, 'sw.js'), 'utf8').match(/const SHELL = (\[[\s\S]*?\]);/)[1];
      writeFileSync(join(ort, 'sw.js'), ALTER_WORKER(n).replace('__SHELL__', () => shell));
      aendere('index.html', (t) => t.replace(/<script>\n\/\*\n \* Seite und Code immer aus derselben Fassung[\s\S]*?<\/script>\n/, ''));
    },
    async ende() { await server.schliessen(); rmSync(ort, { recursive: true, force: true }); },
  };
  return offeneStelle;
}

/** Ein kleines Bild und niedrige Grafik: Hier geht es um Dateien, nicht um Aussehen – so geht es ohne Grafikkarte schnell. */
async function geraet() {
  const k = await browser.newContext({ viewport: { width: 256, height: 144 } });
  await k.addInitScript(() => {
    try { localStorage.setItem('saga-grafik', 'niedrig'); } catch { /* fremde Seite */ }
    // Solange die Maus gefangen ist, sieht die Headless-Shell nach keiner neuen Fassung (das volle Chromium schon)
    HTMLCanvasElement.prototype.requestPointerLock = () => Promise.reject(new Error('im Test nicht'));
  });
  return k;
}
const vorraete = (s) => s.evaluate(async () => (await caches.keys()).sort());
/** Wartet, bis genau dieser Vorrat des Spiels da und voll ist und ein Worker die Seite hat (die Seite darf sich dabei neu laden). */
async function eingerichtet(s, n) {
  for (let i = 0; i < 600; i++) {
    const da = await s.evaluate(async (name) => !!navigator.serviceWorker.controller && (await caches.keys()).filter((k) => k.startsWith('saga-')).join() === name
      && (await (await caches.open(name)).keys()).length > 20, `saga-s${n}`).catch(() => false);
    if (da) return;
    await s.waitForTimeout(100);
  }
  assert.fail(`Fassung ${n} richtet sich nicht ein: ${await vorraete(s).catch(() => '?')}`);
}
/**
 * Wartet, bis diese Fassung eine Sekunde lang im Titel steht (oder das Laden scheitert). Gleich beim ersten Mal wäre zu
 * früh: Ein Neuladen, das beim Laden angestoßen wurde, kann noch unterwegs sein, während die alte Seite fertig wird.
 */
const imTitel = (s, n) => s.waitForFunction((v) => {
  if (/^Fehler/.test(document.getElementById('loadtxt')?.textContent)) return true;
  if (document.getElementById('load')?.style.display !== 'none' || document.getElementById('fassung').textContent !== v) { window.__seit = 0; return false; }
  window.__seit ||= performance.now();
  return performance.now() - window.__seit > 1000;
}, `Version ${n}`, { timeout: 120000 });
/** Öffnet das Spiel und schreibt mit, welche Fassungen bis zum Titel kamen, bis die erwartete da ist. */
async function oeffne(k, url, n) {
  const s = await k.newPage(), fehler = [];
  s.on('pageerror', (e) => fehler.push(String(e)));
  s.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
  let starts = 0;
  s.on('framenavigated', (f) => { if (f === s.mainFrame()) starts++; });
  // Welche Fassung kam bis zum Titel? (Bis der Code läuft, steht in der Seite nur ein Platzhalter.) Oder „Fehler beim Laden“
  await s.addInitScript(() => {
    const uhr = setInterval(() => {
      const f = document.getElementById('fassung'), l = document.getElementById('load'), t = document.getElementById('loadtxt');
      const da = f && l.style.display === 'none' ? f.textContent : t && /^Fehler/.test(t.textContent) && 'Fehler';
      if (!da) return;
      const liste = JSON.parse(sessionStorage.getItem('probe') || '[]');
      if (liste.at(-1) !== da) sessionStorage.setItem('probe', JSON.stringify([...liste, da]));
    }, 20);
    addEventListener('pagehide', () => clearInterval(uhr));
  });
  await s.goto(url);
  await imTitel(s, n).catch(() => {}); // kommt sie nicht, sagt es „gesehen“
  return { s, fehler, gesehen: await s.evaluate(() => JSON.parse(sessionStorage.getItem('probe') || '[]')), starts: () => starts };
}

test('Andere Apps unter derselben Adresse behalten ihren Vorrat; weg kommt nur der eigene alte', async () => {
  // Tobi, 31.12.2026: „Ja“ auf „Saga löscht bei jedem eigenen Update die Offline-Kopien deiner anderen Apps … auch beheben?“
  const o = await stelle();
  o.liefere(JETZT);
  const k = await geraet(), s = await k.newPage();
  await s.goto(`${o.url}manifest.webmanifest`); // irgendeine Datei derselben Adresse: Hier geht es nur um den Worker
  await s.evaluate(async () => {
    for (const name of ['boxenstopp-v121', 'tutto-t8', 'workout-v306', 'saga-s1']) await (await caches.open(name)).put('/probe', new Response(name));
    const r = await navigator.serviceWorker.register('/Saga/sw.js', { scope: '/Saga/' });
    const w = r.installing || r.waiting || r.active;
    await new Promise((ok, nein) => { const sieh = () => { if (w.state === 'activated') ok(); if (w.state === 'redundant') nein(new Error('eingerichtet hat er sich nicht')); }; w.addEventListener('statechange', sieh); sieh(); });
  });
  assert.deepEqual(await vorraete(s), ['boxenstopp-v121', `saga-s${JETZT}`, 'tutto-t8', 'workout-v306']);
  assert.equal(await s.evaluate(async () => (await (await caches.open('boxenstopp-v121')).match('/probe')).text()), 'boxenstopp-v121', 'mit allem, was drin war');
});

test('Bricht das Netz mitten in einem Update weg, läuft die vorige Fassung ganz – nie die neue Seite mit altem Code', async () => {
  const o = await stelle();
  o.liefere(JETZT);
  const k = await geraet();
  const a = await oeffne(k, o.url, JETZT);
  await eingerichtet(a.s, JETZT);
  await a.s.close();
  o.liefere(JETZT + 1);
  let anfragen = 0;
  o.lage.netz = (pfad) => pfad === '/Saga/' && anfragen++ === 0; // die Seite käme noch durch, danach nichts mehr
  for (const mal of ['beim ersten', 'beim zweiten']) {
    const b = await oeffne(k, o.url, JETZT);
    assert.deepEqual([b.gesehen, b.fehler], [[`Version ${JETZT}`], []], `${mal} Öffnen`);
    assert.ok(await b.s.isVisible('#bNew'));
    await b.s.close();
  }
  o.lage.netz = null;
  const c = await oeffne(k, o.url, JETZT + 1);
  assert.deepEqual([c.gesehen.at(-1), c.fehler], [`Version ${JETZT + 1}`, []], 'mit Netz kommt die neue');
});

test('Neue Fassung: kommt beim Öffnen von selbst, nie gemischt, nie mitten im Spiel; Spielstand und Offline-Start bleiben', async () => {
  const o = await stelle();
  // Ein Gerät mit einem Worker bis Version 8
  o.liefere(JETZT - 1, { altBauart: true });
  const k = await geraet();
  const a = await oeffne(k, o.url, JETZT - 1);
  await eingerichtet(a.s, JETZT - 1);
  await a.s.evaluate((stand) => { localStorage.setItem('saga-schildmaid-v1', JSON.stringify(stand)); }, STAND);
  await a.s.close();
  o.liefere(JETZT);
  const b = await oeffne(k, o.url, JETZT);
  assert.deepEqual([b.gesehen, b.fehler], [[`Version ${JETZT}`], []], 'von einem Worker bis Version 8');
  await eingerichtet(b.s, JETZT);
  assert.match(await b.s.textContent('#contInfo'), /Probeheldin · Kapitel 1/, 'Spielstand noch da');
  await b.s.close();

  // Von dieser Fassung auf die nächste, mit Haltbarkeit wie bei GitHub Pages
  o.lage.haltbar = 600;
  o.liefere(JETZT + 1);
  const c = await oeffne(k, o.url, JETZT + 1);
  assert.deepEqual(c.fehler, []);
  assert.ok([`Version ${JETZT + 1}`, `Version ${JETZT},Version ${JETZT + 1}`].includes(c.gesehen.join()), `erst höchstens die alte, dann die neue: ${c.gesehen}`);
  assert.ok(c.starts() <= 2, `lädt höchstens einmal neu (${c.starts()} Starts)`);
  await eingerichtet(c.s, JETZT + 1);

  // Sie spielt, und eine neue Fassung kommt: Das Spiel lädt nicht neu
  await c.s.click('#bCont');
  await c.s.waitForFunction(() => document.body.classList.contains('playing'));
  await c.s.evaluate(() => { window.__nochDa = true; });
  o.liefere(JETZT + 2);
  await c.s.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()));
  await eingerichtet(c.s, JETZT + 2);
  await c.s.waitForTimeout(1500);
  assert.ok(await c.s.evaluate(() => window.__nochDa === true && document.body.classList.contains('playing')), 'mitten im Spiel lädt nichts neu');
  // Pause, zurück zum Titel: Jetzt kommt sie
  await c.s.keyboard.press('Escape');
  await c.s.click('#bTitle');
  await imTitel(c.s, JETZT + 2);
  assert.match(await c.s.textContent('#contInfo'), /Probeheldin · Kapitel 1/, 'Spielstand noch da');
  assert.deepEqual(c.fehler, []);
  await c.s.close();

  // Halb ausgeliefert (Worker und Seite neu, Code noch nicht): Es bleibt bei der ganzen
  o.liefere(JETZT + 3, { nur: ['sw.js', 'index.html'] });
  const d = await oeffne(k, o.url, JETZT + 2);
  await d.s.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()).catch(() => {}));
  await d.s.waitForTimeout(1500);
  assert.deepEqual([d.gesehen, d.fehler, await vorraete(d.s)], [[`Version ${JETZT + 2}`], [], [`saga-s${JETZT + 2}`]], 'halb ausgeliefert ändert nichts');

  // Der Browser räumt den Vorrat weg: Der nächste Aufruf füllt ihn wieder. Danach geht es ohne Netz.
  o.liefere(JETZT + 2);
  await d.s.evaluate(async () => { for (const n of await caches.keys()) await caches.delete(n); });
  await d.s.reload();
  await eingerichtet(d.s, JETZT + 2);
  await d.s.close();
  o.lage.netz = () => false;
  const e = await oeffne(k, `${o.url}?von=probe`, JETZT + 2);
  assert.deepEqual([e.gesehen, e.fehler], [[`Version ${JETZT + 2}`], []], 'ohne Netz');
  assert.match(await e.s.textContent('#contInfo'), /Probeheldin · Kapitel 1/);
});

test('Eine Fassung, die nicht anläuft, wird von der nächsten von selbst abgelöst', async () => {
  const o = await stelle();
  o.liefere(JETZT);
  o.aendere('js/main.js', (t) => `throw new Error('probe: läuft nicht an');\n${t}`);
  const k = await geraet(), s = await k.newPage();
  await s.goto(o.url);
  // Ohne Spiel meldet sich auch kein Worker an – das Gerät hatte schon einen
  await s.evaluate(() => navigator.serviceWorker.register('./sw.js'));
  await eingerichtet(s, JETZT);
  await s.reload();
  await s.waitForTimeout(500);
  assert.equal(await s.evaluate(() => window.SEITE.laeuft), false);
  await s.close();
  o.liefere(JETZT + 1);
  const a = await oeffne(k, o.url, JETZT + 1);
  assert.deepEqual([a.gesehen, a.fehler.filter((x) => !/läuft nicht an/.test(x))], [[`Version ${JETZT + 1}`], []]);
});
