/*
 * Das Spiel im Browser: startet ohne Fehler, Fassung passt zum Service Worker,
 * eine Aufgabe lässt sich erfüllen, der Spielstand übersteht das Neuladen,
 * und ohne Netz startet es aus dem Zwischenspeicher.
 *
 * Mit ?debug hängt das Spiel window.__saga an; damit lassen sich Schritte
 * ohne echte Zeit durchrechnen (run) und Figuren versetzen.
 */
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { starteStatisch } from './statisch.mjs';

const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
let statisch, browser;

before(async () => {
  statisch = await starteStatisch();
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ARGS });
});
after(async () => { await browser?.close(); await statisch?.schliessen(); });

async function neueSeite(kontext, suche = '?debug') {
  const seite = await kontext.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(String(e)));
  seite.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
  await seite.goto(`${statisch.url}/${suche}`);
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  return { seite, fehler };
}

test('Fassung in main.js passt zu VERSION in sw.js, alle Dateien stehen im Vorrat', async () => {
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../js/main.js', import.meta.url), 'utf8');
  const version = sw.match(/const VERSION = 's(\d+)'/)[1];
  const fassung = main.match(/export const FASSUNG = (\d+);/)[1];
  assert.equal(version, fassung, 'VERSION in sw.js und FASSUNG in js/main.js zusammen hochzählen');
  for (const ordner of ['js', 'vendor', 'fonts']) {
    for (const datei of await readdir(new URL(`../${ordner}/`, import.meta.url))) {
      assert.ok(sw.includes(`'./${ordner}/${datei}'`), `${ordner}/${datei} fehlt in SHELL (sw.js)`);
    }
  }
});

test('startet ohne Fehler und zeigt Titel mit Fassung', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  assert.ok(await seite.isVisible('#bNew'));
  const main = await readFile(new URL('../js/main.js', import.meta.url), 'utf8');
  const fassung = main.match(/export const FASSUNG = (\d+);/)[1];
  assert.equal(await seite.textContent('#fassung'), `Version ${fassung}`);
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('neue Saga: erste Aufgabe erfüllen, Spielstand übersteht Neuladen', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await seite.click('#bNew');
  await seite.fill('#nameIn', 'Testheldin');
  await seite.click('#bStart');
  // Dialoge und Kapitelkarte durchklicken, zu Torvald gehen und reden
  const weiter = async () => {
    for (let i = 0; i < 60; i++) {
      const offen = await seite.evaluate(() => document.getElementById('dlg').style.display === 'block' || window.__saga.G.cardOn || window.__saga.G.fading);
      if (!offen) return;
      await seite.evaluate(() => window.__saga.run(2, 1 / 30, ['KeyE']));
      await seite.waitForTimeout(150);
    }
  };
  await weiter();
  assert.equal(await seite.evaluate(() => window.__saga.G.q.def.id), 'morgen');
  await seite.evaluate(() => { const s = window.__saga, n = s.G.npcs.torvald; s.G.player.place(n.pos.x + Math.sin(n.yaw) * 1.6, n.pos.z + Math.cos(n.yaw) * 1.6, 0); s.run(5); s.run(1, 1 / 30, ['KeyE']); });
  await weiter();
  await seite.evaluate(() => window.__saga.run(90));
  const stand = await seite.evaluate(() => ({ q: window.__saga.G.q.def.id, ruhm: window.__saga.G.ruhm }));
  assert.equal(stand.q, 'puppen');
  assert.ok(stand.ruhm >= 5);
  await seite.reload();
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  assert.match(await seite.textContent('#contInfo'), /Testheldin · Kapitel 1/);
  await seite.click('#bCont');
  await seite.evaluate(() => window.__saga.run(30));
  assert.equal(await seite.evaluate(() => window.__saga.G.q.def.id), 'puppen');
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('ohne Netz startet das Spiel aus dem Zwischenspeicher', async () => {
  const eigener = await starteStatisch();
  const kontext = await browser.newContext({ viewport: { width: 1024, height: 640 } });
  const seite = await kontext.newPage();
  await seite.goto(`${eigener.url}/`);
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  await seite.evaluate(() => navigator.serviceWorker.ready);
  await seite.waitForFunction(async () => (await caches.keys()).some((k) => k.startsWith('saga-')), null, { timeout: 60000 });
  await seite.reload();
  await seite.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30000 });
  await eigener.schliessen(); // Server weg = kein Netz (auch für den Service Worker)
  await seite.reload();
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  assert.ok(await seite.isVisible('#bNew'));
  await kontext.close();
});

test('Handy: Knöpfe erscheinen, Stick läuft, Schlag schlägt, Reden-Knopf redet', async () => {
  const kontext = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
  const { seite, fehler } = await neueSeite(kontext);
  assert.ok(await seite.evaluate(() => document.body.classList.contains('touch')), 'Handy erkannt');
  await seite.tap('#bNew');
  await seite.fill('#nameIn', 'Handyheldin');
  await seite.tap('#bStart');
  const zeiger = (ziel, typ, x, y, id = 7) => seite.evaluate(([ziel, typ, x, y, id]) => {
    document.querySelector(ziel).dispatchEvent(new PointerEvent(typ, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, cancelable: true }));
  }, [ziel, typ, x, y, id]);
  // Dialoge per Tippen auf den Bildschirm weiterschalten
  for (let i = 0; i < 80; i++) {
    const offen = await seite.evaluate(() => document.getElementById('dlg').style.display === 'block' || window.__saga.G.cardOn || window.__saga.G.fading);
    if (!offen) break;
    await zeiger('#tLayer', 'pointerdown', 600, 200, 3); await zeiger('#tLayer', 'pointerup', 600, 200, 3);
    await seite.evaluate(() => window.__saga.run(2));
    await seite.waitForTimeout(120);
  }
  await seite.evaluate(() => window.__saga.run(5));
  assert.ok(await seite.isVisible('#tAtk'), 'Schlag-Knopf sichtbar');
  assert.ok(await seite.isVisible('#tPause'), 'Pause-Knopf sichtbar');
  // Stick: links aufsetzen und nach oben ziehen = vorwärts laufen
  const vorher = await seite.evaluate(() => ({ x: window.__saga.G.player.pos.x, z: window.__saga.G.player.pos.z }));
  await zeiger('#tLayer', 'pointerdown', 120, 300);
  await zeiger('#tLayer', 'pointermove', 120, 230);
  await seite.evaluate(() => window.__saga.run(45));
  const nachher = await seite.evaluate(() => ({ x: window.__saga.G.player.pos.x, z: window.__saga.G.player.pos.z }));
  await zeiger('#tLayer', 'pointerup', 120, 230);
  assert.ok(Math.hypot(nachher.x - vorher.x, nachher.z - vorher.z) > 2, 'mit dem Stick gelaufen');
  // Schlag-Knopf
  await zeiger('#tAtk', 'pointerdown', 780, 340, 9);
  await seite.evaluate(() => window.__saga.run(3));
  assert.equal(await seite.evaluate(() => window.__saga.G.player.act && window.__saga.G.player.act.type), 'light');
  await zeiger('#tAtk', 'pointerup', 780, 340, 9);
  // Reden-Knopf bei Torvald
  await seite.evaluate(() => { const s = window.__saga, n = s.G.npcs.torvald; s.G.player.place(n.pos.x + Math.sin(n.yaw) * 1.6, n.pos.z + Math.cos(n.yaw) * 1.6, 0); s.run(10); });
  assert.match(await seite.textContent('#tUse'), /Torvald/);
  await zeiger('#tUse', 'pointerdown', 422, 360, 11);
  await seite.evaluate(() => window.__saga.run(2));
  assert.ok(await seite.evaluate(() => document.getElementById('dlg').style.display === 'block'), 'Dialog offen');
  assert.ok(!(await seite.isVisible('#tAtk')), 'Kampfknöpfe während des Dialogs ausgeblendet');
  assert.match(await seite.textContent('#hint') + ' ' + await seite.textContent('#qO'), /Linke Seite|Torvald|Holzschwert|Sprich/);
  await seite.screenshot({ path: 'test-results/handy.png' });
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Wucht im Kampf: Schwungspur, Trefferstopp, Rutschen beim Fallen, Zeitlupe beim Boss, Schritte', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await seite.click('#bNew');
  await seite.fill('#nameIn', 'Kriegerin');
  await seite.click('#bStart');
  for (let i = 0; i < 60; i++) {
    const offen = await seite.evaluate(() => document.getElementById('dlg').style.display === 'block' || window.__saga.G.cardOn || window.__saga.G.fading);
    if (!offen) break;
    await seite.evaluate(() => window.__saga.run(2, 1 / 30, ['KeyE']));
    await seite.waitForTimeout(150);
  }
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, P = G.player;
    s.setupChapter(2); G.lockInput = false;
    const stops = []; const stop = G.stop.bind(G); G.stop = (t) => { stops.push(t); stop(t); };
    // Schritte beim Laufen
    let schritte = 0; const step = G.snd.step.bind(G.snd); G.snd.step = (...a) => { schritte++; step(...a); };
    P.place(10, 10, 0); s.keys.add('KeyW'); s.run(40); s.keys.delete('KeyW'); s.run(10);
    // ein Räuber direkt vor ihr
    P.place(10, 10, 0);
    const e = G.spawn('bandit', 10, 11.6, { alert: true, yaw: Math.PI }); e.cd = 99;
    const hp0 = e.hp; let spur = 0, punkte = 0;
    s.run(1, 1 / 30, ['KeyJ']);
    for (let i = 0; i < 20; i++) { s.run(1); spur = Math.max(spur, G.fx.trails.length); for (const t of G.fx.trails) punkte = Math.max(punkte, t.s.length); }
    const getroffen = e.hp < hp0;
    // umfallen: der Körper rutscht weg
    e.damage(e.hp + 10, P, { heavy: true, knock: 6 });
    const x0 = e.pos.x, z0 = e.pos.z; s.run(15);
    const rutsch = Math.hypot(e.pos.x - x0, e.pos.z - z0);
    // Boss besiegt: Zeitlupe
    const b = G.spawn('boar', 30, 30, {}); b.damage(b.hp + 10, P, { heavy: true });
    return { stops, spur, punkte, getroffen, rutsch, slow: G.slowT, schritte, kante: !!P.model.weaponEdge };
  });
  assert.ok(r.kante, 'Figur kennt ihre Klinge');
  assert.ok(r.getroffen, 'Schlag hat getroffen');
  assert.ok(r.spur >= 1 && r.punkte >= 3, `Schwungspur gezeichnet (${r.spur}, ${r.punkte} Punkte)`);
  assert.ok(r.stops.length >= 1 && r.stops[0] >= 0.04, 'Trefferstopp');
  assert.ok(r.rutsch > 0.3, `besiegter Gegner rutscht (${r.rutsch.toFixed(2)} m)`);
  assert.ok(r.slow > 1, 'Zeitlupe nach dem Boss');
  assert.ok(r.schritte >= 3, `Schritte zu hören (${r.schritte})`);
  assert.deepEqual(fehler, []);
  await kontext.close();
});
