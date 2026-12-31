/*
 * Das Spiel im Browser: startet ohne Fehler, Fassung passt zum Service Worker,
 * eine Aufgabe lässt sich erfüllen, der Spielstand übersteht das Neuladen,
 * und ohne Netz startet es aus dem Zwischenspeicher.
 *
 * Mit ?debug hängt das Spiel window.__saga an; damit lassen sich Schritte
 * ohne echte Zeit durchrechnen (run) und Figuren versetzen.
 */
import { after, afterEach, before, beforeEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { chromium } from 'playwright';
import { starteStatisch } from './statisch.mjs';

const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'];
const WOLKE = 'https://vjyohppohmvhhxgwouti.supabase.co/**';
let statisch, browser;

before(async () => { statisch = await starteStatisch(); });
after(async () => { await statisch?.schliessen(); });
// Jeder Test bekommt einen frischen Browser. Bis Version 8 teilten sich alle einen: Lief ein Test in die Zeit, malte seine
// Seite im Hintergrund weiter, ohne Grafikkarte blieb für die nächsten nichts übrig, und sie wurden der Reihe nach rot.
beforeEach(async () => {
  browser = await chromium.launch({ executablePath: process.env.CHROME || undefined, args: ARGS });
  // Tests schreiben nie in Tobis echtes Supabase: ohne { netz: true } ist es gesperrt
  const neu = browser.newContext.bind(browser);
  browser.newContext = async (o = {}) => {
    const { netz, ...rest } = o;
    const k = await neu(rest);
    if (!netz) await k.route(WOLKE, (r) => r.abort());
    return k;
  };
});
afterEach(async () => { await browser?.close(); });

async function neueSeite(kontext, suche = '?debug') {
  const seite = await kontext.newPage();
  const fehler = [];
  seite.on('pageerror', (e) => fehler.push(String(e)));
  seite.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) fehler.push(m.text()); });
  await seite.goto(`${statisch.url}/${suche}`);
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  return { seite, fehler };
}

test('Fassung in main.js passt zu VERSION in sw.js und zur Seite, alle Dateien stehen im Vorrat', async () => {
  const sw = await readFile(new URL('../sw.js', import.meta.url), 'utf8');
  const main = await readFile(new URL('../js/main.js', import.meta.url), 'utf8');
  const seite = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const version = sw.match(/const VERSION = 's(\d+)'/)[1];
  const fassung = main.match(/export const FASSUNG = (\d+);/)[1];
  // Passt eine der drei nicht, richtet sich die neue Fassung auf keinem Gerät ein (fuellen() in sw.js)
  assert.equal(version, fassung, 'VERSION in sw.js und FASSUNG in js/main.js zusammen hochzählen');
  assert.equal(seite.match(/var SEITE = \{ fassung: 's(\d+)'/)[1], version, 'die Fassung oben in index.html auch');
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
  await vorspannWeg(seite);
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

test('ohne Netz startet das Spiel aus dem Zwischenspeicher', async (t) => {
  const eigener = await starteStatisch();
  t.after(() => eigener.schliessen()); // auch wenn der Test rot ist, sonst hält der Server den ganzen Lauf offen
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
  // erst das Installations-Pop-up wegtippen
  await seite.tap('#instLater');
  await seite.tap('#bNew');
  await seite.fill('#nameIn', 'Handyheldin');
  await seite.tap('#bStart');
  await vorspannWeg(seite, true);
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
  await vorspannWeg(seite);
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

// Dialoge, Kapitelkarte und Überblendung durchklicken
// Neue Saga beginnt mit dem Drachen-Vorspann; die meisten Tests überspringen ihn
async function vorspannWeg(seite, tippen = false) {
  await seite.waitForFunction(() => window.__saga.state === 'intro', null, { timeout: 10000 });
  if (tippen) await seite.tap('#introSkip'); else await seite.click('#introSkip');
  await seite.evaluate(() => {
    const s = window.__saga, war = s.manual;
    for (let n = 0; n < 120 && s.state === 'intro'; n++) s.run(1, 1 / 30);
    if (!war) s.auto();
  });
}
async function weiterKlicken(seite) {
  for (let i = 0; i < 60; i++) {
    const offen = await seite.evaluate(() => document.getElementById('dlg').style.display === 'block' || window.__saga.G.cardOn || window.__saga.G.fading);
    if (!offen) return;
    await seite.evaluate(() => window.__saga.run(2, 1 / 30, ['KeyE']));
    await seite.waitForTimeout(120);
  }
}

test('Hühnerjagd: jedes Huhn ist zu fangen, der Zähler springt sofort, Amy hält es hoch, dann sitzt es im Stall', async () => {
  // Tobi, 17.12.2026: „die Hühner sind immer despawnt, wenn man sich genähert hat, ohne dass es als gefangen gezählt hat“
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await seite.click('#bNew');
  await seite.fill('#nameIn', 'Hühnerheldin');
  await seite.click('#bStart');
  await vorspannWeg(seite);
  await weiterKlicken(seite);
  await seite.evaluate(async () => {
    const s = window.__saga, G = s.G;
    const { QUESTS } = await import('./js/quests.js');
    s.startQuest(QUESTS[1].findIndex((q) => q.id === 'huehner')); s.placeAtCheckpoint();
    const n = G.npcs.gunnhild; G.player.place(n.pos.x + Math.sin(n.yaw) * 1.6, n.pos.z + Math.cos(n.yaw) * 1.6, 0);
    s.run(3); s.run(1, 1 / 30, ['KeyE']);
  });
  await weiterKlicken(seite);
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, P = G.player, out = [];
    const huehner = G.enemies.filter((e) => e.tag === 'huhn');
    for (const h of huehner) {
      // ohne Rennen, nur gehen: von schräg hinten auf das Huhn zu
      P.place(h.pos.x + 5, h.pos.z + 5, 0);
      let f = 0, raute = false;
      for (; f < 600 && h.tag === 'huhn'; f++) {
        s.setCam(Math.atan2(h.pos.x - P.pos.x, h.pos.z - P.pos.z), 0.3);
        s.keys.add('KeyW'); s.run(1);
        raute ||= G.scene.children.some((m) => m.isMesh && m.renderOrder === 10 && m.material.depthTest === false && Math.hypot(m.position.x - h.pos.x, m.position.z - h.pos.z) < 0.01);
      }
      s.keys.delete('KeyW');
      const zaehler = document.getElementById('qO').textContent;
      const toast = [...document.querySelectorAll('.toast')].map((t) => t.textContent).join('|');
      s.run(4);
      const hoch = h.pos.y - P.pos.y;
      s.run(40);
      out.push({ f, zaehler, toast, hoch, raute, stall: Math.hypot(h.pos.x - 10, h.pos.z - 34), dabei: G.enemies.includes(h) });
    }
    return { out, count: G.q ? G.q.count : null, q: G.q && G.q.def.id };
  });
  r.out.forEach((h, i) => {
    assert.ok(h.f < 600, `Huhn ${i + 1} gefangen (nach ${h.f} Bildern)`);
    assert.ok(h.raute, `Huhn ${i + 1} hat eine Raute, die man durch Amy hindurch sieht`);
    assert.match(h.zaehler, new RegExp(`\\(${i + 1}/6\\)`), `Zähler springt sofort auf ${i + 1}`);
    assert.match(h.toast, new RegExp(`Huhn gefangen! ${i + 1} von 6`));
    assert.ok(h.hoch > 0.5, `Amy hält Huhn ${i + 1} hoch (${h.hoch.toFixed(2)} m)`);
    assert.ok(h.dabei && h.stall < 6, `Huhn ${i + 1} sitzt danach im Stall (${h.stall.toFixed(1)} m)`);
  });
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Vorspann: erwachsene Amy gegen den Drachen, Standbild mit Untertitel, dann beginnt die Saga als Kind', async () => {
  // Tobi, 17.12.2026: „Lass das game mal starten mit soner übelst geilen 3d Szene wo Amy erwachsen ist und gegen nen Drachen kämpft …
  // Und als Untertitel "Well, You probaly be wondering how i Ended up in this Situation. Well, let me explain" und dann geht halt das Spiel so los und sie ist n kind“
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext, '?debug&noinst');
  await seite.click('#bNew');
  await seite.fill('#nameIn', 'Drachenheldin');
  await seite.click('#bStart');
  await seite.waitForFunction(() => window.__saga.state === 'intro', null, { timeout: 10000 });
  // Film bis zum Standbild abspielen: Drache fliegt, landet, speit Feuer, Amy springt
  const film = await seite.evaluate(() => {
    const s = window.__saga, I = s.intro, G = s.G, beob = { hoch: 0, feuer: 0, block: 0, sprung: 0 };
    for (let n = 0; n < 1200 && I.phase === 'film'; n++) {
      s.run(1, 1 / 30);
      if (I.st < 4) beob.hoch = Math.max(beob.hoch, I.dragon.root.position.y - I.A.y);
      if (I.st > 7.6 && I.st < 9.2) beob.feuer = Math.max(beob.feuer, I.fl.size.filter((v, i) => v > 0 && I.fl.kind[i] === 0).length);
      if (I.st > 8 && I.st < 9) beob.block = Math.max(beob.block, G.player.model.P.alx < -1 ? 1 : 0);
      if (I.leap) beob.sprung = Math.max(beob.sprung, G.player.pos.y - I.A.y);
    }
    return { ...beob, phase: I.phase, h: G.player.h, st: I.st };
  });
  assert.equal(film.phase, 'freeze', 'Film endet im Standbild');
  assert.ok(film.h > 1.9, 'Amy ist erwachsen (' + film.h + ')');
  assert.ok(film.hoch > 8, 'der Drache fliegt erst über der Arena');
  assert.ok(film.feuer > 80, 'Feueratem: viele Flammen gleichzeitig (' + film.feuer + ')');
  assert.equal(film.block, 1, 'Amy hält den Schild ins Feuer');
  assert.ok(film.sprung > 1.5, 'Amy springt dem Drachen entgegen (' + film.sprung + ')');
  // Standbild: Sepia, Untertitel tippt sich nach und nach
  await seite.evaluate(() => window.__saga.run(150, 1 / 30));
  const bild = await seite.evaluate(() => ({ sub: document.getElementById('introSub').textContent, sepia: document.getElementById('c').classList.contains('standbild'), st: window.__saga.intro.st }));
  assert.ok(bild.sepia, 'Standbild ist eingefärbt');
  assert.match(bild.sub, /wondering how I ended up in this situation\./);
  assert.match(bild.sub, /let me explain/);
  assert.ok(Math.abs(bild.st - film.st) < 1e-6, 'im Standbild bewegt sich nichts');
  // dann: „Viele Jahre früher …“ und das Spiel beginnt mit Amy als Kind
  const ende = await seite.evaluate(() => {
    const s = window.__saga; let spaeter = false;
    for (let n = 0; n < 600 && s.state === 'intro'; n++) { s.run(1, 1 / 30); spaeter ||= document.getElementById('intro').classList.contains('later'); }
    return { state: s.state, spaeter, kapitel: s.G.chapter, h: s.G.player.h, sepia: document.getElementById('c').classList.contains('standbild') };
  });
  assert.ok(ende.spaeter, '„Viele Jahre früher …“ wurde gezeigt');
  assert.equal(ende.state, 'play'); assert.equal(ende.kapitel, 1);
  assert.ok(ende.h < 1.3, 'die Saga beginnt als Kind'); assert.ok(!ende.sepia, 'Farben wieder normal');
  const save = await seite.evaluate(() => JSON.parse(localStorage.getItem('saga-schildmaid-v1')));
  assert.equal(save.name, 'Drachenheldin'); assert.equal(save.ch, 1);
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Vorspann: überspringen per Knopf und Taste, vom Titel aus noch einmal ansehen', async () => {
  const kontext = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const { seite, fehler } = await neueSeite(kontext, '?debug&noinst');
  // vom Titel: ansehen und überspringen, danach wieder Titel ohne Spielstand
  await seite.tap('#bIntro');
  await seite.waitForFunction(() => window.__saga.state === 'intro');
  await seite.evaluate(() => window.__saga.run(60, 1 / 30));
  await seite.tap('#introSkip');
  await seite.evaluate(() => { const s = window.__saga; for (let n = 0; n < 60 && s.state === 'intro'; n++) s.run(1, 1 / 30); });
  const t = await seite.evaluate(() => ({ state: window.__saga.state, titel: document.getElementById('title').classList.contains('on'), save: localStorage.getItem('saga-schildmaid-v1'), h: window.__saga.G.player.h }));
  assert.equal(t.state, 'title'); assert.ok(t.titel); assert.equal(t.save, null, 'Ansehen legt keinen Spielstand an'); assert.ok(t.h < 1.3);
  // neue Saga: Escape überspringt
  await seite.tap('#bNew'); await seite.tap('#bStart');
  await seite.waitForFunction(() => window.__saga.state === 'intro');
  await seite.keyboard.press('Escape');
  await seite.evaluate(() => { const s = window.__saga; for (let n = 0; n < 60 && s.state === 'intro'; n++) s.run(1, 1 / 30); });
  assert.equal(await seite.evaluate(() => window.__saga.state), 'play');
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Figurenbauer: Figur steht sichtbar neben dem Feld, jede Wahl ändert sie sofort, Amy ist voreingestellt', async () => {
  // Tobi, 17.12.2026: „beim Figurenkonfigurator rechts die Figur sichtbar, damit man sehen kann, wie sich Entscheidungen zu Hautfarbe usw. auswirken“
  for (const [w, h, handy] of [[1280, 720, false], [844, 390, true], [390, 844, true]]) {
    const kontext = await browser.newContext({ viewport: { width: w, height: h }, hasTouch: handy, isMobile: handy });
    const { seite, fehler } = await neueSeite(kontext, '?debug&noinst');
    await seite.click('#bNew');
    await seite.evaluate(() => window.__saga.run(30));
    const lage = () => seite.evaluate(() => {
      const s = window.__saga, G = s.G, P = G.player, cam = G.camera;
      cam.updateMatrixWorld();
      const mitte = P.pos.clone(); mitte.y += P.h * 0.5; mitte.project(cam);
      const kopf = P.pos.clone(); kopf.y += P.h; kopf.project(cam);
      const fuss = P.pos.clone().project(cam);
      const b = document.querySelector('#create .box').getBoundingClientRect();
      const px = (v) => [(v.x * 0.5 + 0.5) * innerWidth, (-v.y * 0.5 + 0.5) * innerHeight];
      return { mitte: px(mitte), kopf: px(kopf), fuss: px(fuss), box: { r: b.right, t: b.top }, hoch: innerHeight >= innerWidth };
    });
    const l = await lage();
    if (l.hoch) assert.ok(l.fuss[1] < l.box.t, `${w}×${h}: Figur über dem Feld (Füße ${l.fuss[1].toFixed(0)} < ${l.box.t.toFixed(0)})`);
    else assert.ok(l.mitte[0] > l.box.r, `${w}×${h}: Figur rechts neben dem Feld (${l.mitte[0].toFixed(0)} > ${l.box.r.toFixed(0)})`);
    assert.ok(l.kopf[1] > 0 && l.fuss[1] < h, `${w}×${h}: ganze Figur im Bild`);
    assert.ok(l.fuss[1] - l.kopf[1] > h * 0.25, `${w}×${h}: Figur groß genug (${(l.fuss[1] - l.kopf[1]).toFixed(0)} px)`);
    // Amy voreingestellt
    const look = await seite.evaluate(() => ({ ...window.__saga.G.look }));
    assert.deepEqual(look, { hair: 'kastanie', skin: '#f3d3bd', eyes: '#4f7286', style: 'locken', freckles: true });
    if (!handy) {
      // jede Wahl baut die Figur neu
      const vorher = await seite.evaluate(() => window.__saga.G.player.model.root.uuid);
      await seite.click('#eyeSw button[data-e="#5b7a4e"]');
      await seite.click('#frkT');
      await seite.click('#styleCh .chip[data-st="bun"]');
      await seite.click('#ageSeg button[data-a="5"]');
      await seite.evaluate(() => window.__saga.run(30));
      const nachher = await seite.evaluate(() => ({ id: window.__saga.G.player.model.root.uuid, look: { ...window.__saga.G.look }, h: window.__saga.G.player.h }));
      assert.notEqual(nachher.id, vorher, 'Figur neu gebaut');
      assert.equal(nachher.look.eyes, '#5b7a4e'); assert.equal(nachher.look.freckles, false); assert.equal(nachher.look.style, 'bun');
      assert.ok(nachher.h > 1.8, 'Vorschau als Erwachsene');
      const l5 = await lage();
      assert.ok(l5.kopf[1] > 0 && l5.mitte[0] > l5.box.r, 'auch die Erwachsene steht ganz im Bild neben dem Feld');
      // Start: Kind mit gewähltem Aussehen, im Spielstand gemerkt
      await seite.fill('#nameIn', 'Amy');
      await seite.click('#bStart');
      await vorspannWeg(seite);
      await seite.evaluate(() => window.__saga.run(5));
      const st = await seite.evaluate(() => ({ save: JSON.parse(localStorage.getItem('saga-schildmaid-v1')), h: window.__saga.G.player.h, view: !!(window.__saga.G.camera.view && window.__saga.G.camera.view.enabled) }));
      assert.equal(st.save.look.style, 'bun'); assert.equal(st.save.look.eyes, '#5b7a4e');
      assert.ok(st.h < 1.3, 'Spiel beginnt als Kind');
      assert.ok(!st.view, 'Kamera im Spiel wieder normal');
    }
    assert.deepEqual(fehler, []);
    await kontext.close();
  }
});

test('alter Spielstand ohne Frisur und Augen lädt weiter', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await kontext.addInitScript(() => {
    if (!sessionStorage.getItem('gesetzt')) {
      sessionStorage.setItem('gesetzt', '1');
      localStorage.setItem('saga-schildmaid-v1', JSON.stringify({ v: 1, name: 'Altheldin', look: { hair: 'blond', skin: '#eac0a0' }, ch: 2, qi: 1, ruhm: 120, chRuhm: 20, runes: [], stats: { kills: 3, time: 100, deaths: 0 }, done: false }));
    }
  });
  const { seite, fehler } = await neueSeite(kontext);
  assert.match(await seite.textContent('#contInfo'), /Altheldin · Kapitel 2/);
  await seite.click('#bCont');
  await weiterKlicken(seite);
  await seite.evaluate(() => window.__saga.run(10));
  const r = await seite.evaluate(() => ({ ch: window.__saga.G.chapter, look: window.__saga.G.look, ok: !!window.__saga.G.player.model }));
  assert.equal(r.ch, 2); assert.equal(r.look.hair, 'blond'); assert.ok(r.ok);
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Installieren: Pop-up erklärt es auf dem Handy, Später schließt, „Nicht mehr anzeigen“ hält', async () => {
  // Tobi, 17.12.2026: „Natürlich mit Pop up, wie sie's auf ihrem Handy installiert“ – „in der App soll's ein Pop-up geben“
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const kontext = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, userAgent: iphone });
  const { seite, fehler } = await neueSeite(kontext);
  assert.ok(await seite.isVisible('#inst'), 'Pop-up erscheint von selbst');
  assert.match(await seite.textContent('#instHow'), /Zum Home-Bildschirm/);
  await seite.tap('#instLater');
  assert.ok(!(await seite.isVisible('#inst')), 'Später schließt');
  await seite.tap('#bInstall');
  assert.ok(await seite.isVisible('#inst'), 'Titel-Knopf öffnet es wieder');
  await seite.tap('#instNever');
  await seite.reload();
  await seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  await seite.waitForTimeout(200);
  assert.ok(!(await seite.isVisible('#inst')), 'nach „Nicht mehr anzeigen“ bleibt es zu');
  assert.deepEqual(fehler, []);
  await kontext.close();
  // am Laptop nicht von selbst
  const k2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const s2 = await neueSeite(k2);
  await s2.seite.waitForTimeout(200);
  assert.ok(!(await s2.seite.isVisible('#inst')), 'am Laptop kein Pop-up von selbst');
  assert.ok(await s2.seite.isVisible('#bInstall'), 'aber der Knopf im Titel ist da');
  await k2.close();
});

// Nachbau der zwei Supabase-Funktionen (saga_laden, saga_speichern) mit derselben Regel
function wolkeAttrappe() {
  const db = new Map(), log = [];
  let offline = false;
  const kopf = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST, OPTIONS' };
  const antwort = (route, status, body) => route.fulfill({ status, headers: { ...kopf, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  const handler = async (route) => {
    const req = route.request();
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: kopf });
    if (offline) return route.abort();
    const name = req.url().split('/rpc/')[1];
    const b = JSON.parse(req.postData() || '{}');
    log.push(name);
    if (!/^[A-HJ-NP-Z2-9]{12}$/.test(b.p_code || '')) return antwort(route, 400, { code: '22023' });
    const r = db.get(b.p_code);
    if (name === 'saga_laden') return antwort(route, 200, r ? { daten: r.daten, gen: r.gen, rang: r.rang } : null);
    if (!r || b.p_gen > r.gen || (b.p_gen === r.gen && b.p_rang >= r.rang)) {
      db.set(b.p_code, { daten: b.p_daten, gen: b.p_gen, rang: b.p_rang });
      return antwort(route, 200, { angenommen: true, gen: b.p_gen, rang: b.p_rang });
    }
    return antwort(route, 200, { angenommen: false, daten: r.daten, gen: r.gen, rang: r.rang });
  };
  return { db, log, handler, set offline(v) { offline = v; } };
}

test('Auf allen Geräten: Laptop spielt, Handy holt per Link die Saga, der Weitere gewinnt, ohne Netz geht es weiter', async () => {
  // Tobi, 17.12.2026: „Lass machen dass sie sowohl auf Handy, ipad und Laptop zocken kann und es ein spielstand ist der sich zwischen den Geräten synchronisiert“
  const wolke = wolkeAttrappe();
  // Laptop: neue Saga, erste Aufgabe
  const kA = await browser.newContext({ viewport: { width: 1280, height: 720 }, netz: true });
  await kA.route(WOLKE, wolke.handler);
  const A = await neueSeite(kA);
  await A.seite.click('#bNew');
  await A.seite.fill('#nameIn', 'Wolkenheldin');
  await A.seite.click('#bStart');
  await vorspannWeg(A.seite);
  await weiterKlicken(A.seite);
  await A.seite.evaluate(() => { const s = window.__saga, n = s.G.npcs.torvald; s.G.player.place(n.pos.x + Math.sin(n.yaw) * 1.6, n.pos.z + Math.cos(n.yaw) * 1.6, 0); s.run(5); s.run(1, 1 / 30, ['KeyE']); });
  await weiterKlicken(A.seite);
  await A.seite.evaluate(() => window.__saga.run(90));
  await A.seite.evaluate(() => window.__saga.G.sync.jetzt(true));
  const code = await A.seite.evaluate(() => window.__saga.G.sync.code);
  assert.match(code, /^[A-HJ-NP-Z2-9]{12}$/, 'Gerät hat einen Code bekommen');
  assert.equal(wolke.db.get(code).daten.name, 'Wolkenheldin', 'Spielstand liegt in der Wolke');
  assert.equal(wolke.db.get(code).daten.qi, 1);

  // Handy: Link mit Code öffnen, Saga ist da
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  const kB = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, userAgent: iphone, netz: true });
  await kB.route(WOLKE, wolke.handler);
  const B = await neueSeite(kB, `?debug#code=${code.slice(0, 4)}-${code.slice(4, 8)}-${code.slice(8)}`);
  await B.seite.waitForFunction(() => /Wolkenheldin · Kapitel 1/.test(document.getElementById('contInfo').textContent), null, { timeout: 15000 });
  assert.equal(await B.seite.evaluate(() => location.hash), '', 'Code aus der Adresse entfernt');
  assert.equal(await B.seite.evaluate(() => window.__saga.G.sync.code), code);
  await B.seite.tap('#instLater');
  await B.seite.tap('#bCont');
  await B.seite.evaluate(() => window.__saga.run(30));
  assert.equal(await B.seite.evaluate(() => window.__saga.G.q.def.id), 'puppen', 'Handy macht an derselben Stelle weiter');
  // Handy kommt weiter
  const ruhmB = await B.seite.evaluate(async () => { const s = window.__saga, G = s.G; G.ruhm += 40; G.stats.time += 300; s.save(); await G.sync.jetzt(true); return G.ruhm; });
  assert.equal(wolke.db.get(code).daten.ruhm, ruhmB);

  // Laptop: neu geladen holt den weiteren Stand vom Handy
  await A.seite.reload();
  await A.seite.waitForFunction(() => document.getElementById('load').style.display === 'none', null, { timeout: 120000 });
  await A.seite.waitForFunction((r) => (JSON.parse(localStorage.getItem('saga-schildmaid-v1')) || {}).ruhm === r, ruhmB, { timeout: 15000 });
  assert.match(await A.seite.textContent('#syncInfo'), new RegExp(`Code ${code.slice(0, 4)}-`));

  // ohne Netz: weiterspielen, kein Fehler, später wird hochgeladen
  wolke.offline = true;
  await A.seite.click('#bCont');
  await weiterKlicken(A.seite);
  await A.seite.evaluate(async () => { const s = window.__saga, G = s.G; G.ruhm += 25; G.stats.time += 100; s.save(); await G.sync.jetzt(true); });
  assert.equal(await A.seite.evaluate(() => window.__saga.G.sync.status), 'offline');
  wolke.offline = false;
  await A.seite.evaluate(async () => { await window.__saga.G.sync.abgleichen(); });
  assert.equal(wolke.db.get(code).daten.ruhm, ruhmB + 25, 'nach dem Netz hochgeladen');

  // neue Saga nur nach Rückfrage
  await A.seite.evaluate(() => window.__saga.openPause());
  await A.seite.click('#bTitle');
  await A.seite.click('#bNew');
  assert.ok(await A.seite.isVisible('#frage'), 'fragt vor dem Ersetzen');
  await A.seite.click('#frageB .btn:nth-child(2)');
  assert.ok(!(await A.seite.isVisible('#create')), 'Abbrechen lässt die Saga stehen');

  assert.deepEqual(A.fehler, []);
  assert.deepEqual(B.fehler, []);
  await kA.close(); await kB.close();
});

test('Auf allen Geräten: Code eingeben, bei zwei verschiedenen Sagas wird gefragt', async () => {
  const wolke = wolkeAttrappe();
  wolke.db.set('K7QMXR4P2HTB', { daten: { v: 1, name: 'Wolkenamy', look: { hair: 'kastanie', skin: '#f3d3bd' }, ch: 3, qi: 2, ruhm: 300, chRuhm: 40, runes: [], stats: { kills: 9, time: 2000, deaths: 1 }, done: false, gen: 1000 }, gen: 1000, rang: 3e14 });
  const k = await browser.newContext({ viewport: { width: 1280, height: 720 }, netz: true });
  await k.route(WOLKE, wolke.handler);
  await k.addInitScript(() => {
    if (!sessionStorage.getItem('gesetzt')) {
      sessionStorage.setItem('gesetzt', '1');
      localStorage.setItem('saga-schildmaid-v1', JSON.stringify({ v: 1, name: 'Laptopheldin', look: { hair: 'blond', skin: '#eac0a0' }, ch: 1, qi: 1, ruhm: 10, chRuhm: 10, runes: [], stats: { kills: 0, time: 60, deaths: 0 }, done: false, gen: 5000 }));
    }
  });
  const { seite, fehler } = await neueSeite(k);
  await seite.click('#bSync');
  assert.ok(await seite.isVisible('#sync'));
  assert.match(await seite.textContent('#syncCode'), /^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/, 'eigener Code wird angezeigt');
  // Version 7: Tobis Übersicht „Meine Apps“ zeigt, wann und wie weit gespielt wird – das steht hier
  assert.ok(await seite.isVisible('#syncTobi'), 'sagt, dass Tobi sieht, wann und wie weit gespielt wird');
  assert.equal(await seite.textContent('#syncTobi'), 'Tobi sieht in seiner Übersicht, wann und wie weit gespielt wird.');
  await seite.fill('#syncIn', 'k7qm xr4p 2htb');
  await seite.click('#syncGo');
  await seite.waitForSelector('#frage.on');
  assert.match(await seite.textContent('#frageT'), /Wolkenamy · Kapitel 3/);
  assert.match(await seite.textContent('#frageT'), /Laptopheldin · Kapitel 1/);
  await seite.click('#frageB .btn:nth-child(1)');
  await seite.waitForFunction(() => /Saga geholt/.test(document.getElementById('syncMsg').textContent));
  assert.match(await seite.textContent('#contInfo'), /Wolkenamy · Kapitel 3/);
  assert.equal(await seite.evaluate(() => window.__saga.G.sync.code), 'K7QMXR4P2HTB');
  assert.deepEqual(fehler, []);
  await k.close();
});

// ---------------- Version 8: Grafik-Sprung, Anvisieren, faire Bosse, Schwierigkeit ----------------
async function insSpiel(seite, schwierigkeit) {
  await seite.click('#bNew');
  if (schwierigkeit) await seite.click(`#diffCh .chip[data-d="${schwierigkeit}"]`);
  await seite.click('#bStart');
  await vorspannWeg(seite);
  await weiterKlicken(seite);
  await seite.evaluate(() => { const G = window.__saga.G; document.getElementById('card').classList.remove('on', 'vis'); G.cardOn = false; G.lockInput = false; });
}

test('Grafik: Leuchten, Himmel mit Sonne, Wasser, Gras; die Stufe regelt sich bei wenig Bildern selbst herunter', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext, '?debug&gfx=auto');
  await insSpiel(seite);
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, W = G.world;
    s.run(30);
    const g = s.gfx();
    return {
      g, gras: [...W.grass.cache.values()].filter(Boolean).length, grasSichtbar: W.grass.group.visible,
      himmel: W.sky.material.type, sonne: W.sky.material.uniforms.uSun.value.length() > 0.9,
      wasser: W.water.material.type, tiefe: !!W.water.material.uniforms.tH.value, wolken: W.clouds.children[0].children[0].type,
      stufen: s.aq().level,
    };
  });
  assert.equal(r.g.mode, 'auto');
  assert.equal(r.g.level, 2, 'Laptop beginnt auf hoher Stufe');
  assert.ok(r.g.on && r.g.samples === 4 && r.g.dof, 'Nachbearbeitung mit Kantenglättung und Unschärfe in der Ferne');
  assert.equal(r.g.grade, 1, 'Farbstimmung von Kapitel 1');
  assert.ok(r.gras > 3 && r.grasSichtbar, 'Gras um die Heldin');
  assert.equal(r.himmel, 'ShaderMaterial'); assert.ok(r.sonne);
  assert.equal(r.wasser, 'ShaderMaterial'); assert.ok(r.tiefe, 'Wasser kennt die Tiefe (Schaum am Ufer)');
  assert.equal(r.wolken, 'Sprite', 'weiche Wolken statt Klötze');
  // wenig Bilder pro Sekunde: erst mittel, dann niedrig (ohne Nachbearbeitung, ohne Schatten, ohne Gras)
  const stufen = await seite.evaluate(() => {
    const s = window.__saga, aq = s.aq(), G = s.G, out = [];
    for (let i = 0; i < 260; i++) aq.frame(1 / 30);
    out.push(s.gfx().level);
    for (let i = 0; i < 200; i++) aq.frame(1 / 20);
    const g = s.gfx();
    out.push(g.level, g.on, G.world.grass.group.visible);
    return out;
  });
  assert.deepEqual(stufen, [1, 0, false, false]);
  // Pause-Menü: Automatisch → Hoch → Niedrig, wird gemerkt
  await seite.evaluate(() => window.__saga.openPause());
  await seite.click('#tGfx');
  assert.equal(await seite.textContent('#tGfx'), 'Hoch');
  assert.equal(await seite.evaluate(() => [window.__saga.gfx().level, localStorage.getItem('saga-grafik')].join()), '2,hoch');
  await seite.click('#tGfx');
  assert.equal(await seite.textContent('#tGfx'), 'Niedrig');
  assert.equal(await seite.evaluate(() => window.__saga.gfx().level), 0);
  await seite.click('#tGfx');
  assert.match(await seite.textContent('#tGfx'), /^Automatisch/);
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Anvisieren: T fixiert den nächsten Gegner, Kamera und Schläge folgen, fällt er, springt die Sperre weiter', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await insSpiel(seite);
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, P = G.player;
    s.setupChapter(2, 0.5); G.lockInput = false; G.q = null;
    for (const e of G.enemies) { e.alive = false; e.remove = true; }
    s.run(2);
    P.place(20, 20, 0); s.setCam(Math.PI, 0.25);
    const a = G.spawn('wolf', 20, 25, { alert: true }), b = G.spawn('wolf', 26, 28, { alert: true });
    a.cd = b.cd = 99;
    s.run(1, 1 / 30, ['KeyT']);
    const erstes = s.lock === a;
    s.run(40); // Kamera dreht sich zum Ziel (Blick nach +z)
    const soll = Math.atan2(a.pos.x - P.pos.x, a.pos.z - P.pos.z), d = s.cam[0] - soll;
    const blick = Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
    const marke = G.scene.children.some((o) => o.isMesh && o.geometry && o.geometry.type === 'ConeGeometry' && o.visible && Math.abs(o.position.x - a.pos.x) < 0.01);
    // Schlag dreht die Heldin zum Ziel, auch wenn sie woandershin schaut
    P.place(20, 23.4, Math.PI);
    s.run(1, 1 / 30, ['KeyJ']); s.run(12);
    const getroffen = a.hp < a.maxHp;
    // Ziel fällt: Sperre springt zum anderen Wolf
    a.damage(a.hp + 10, P, {}); s.run(2);
    const weiter = s.lock === b;
    s.run(1, 1 / 30, ['KeyT']);
    return { erstes, blick, marke, getroffen, weiter, los: s.lock === null };
  });
  assert.ok(r.erstes, 'T visiert den nächsten Gegner an');
  assert.ok(r.blick < 0.3, `Kamera dreht sich zum Ziel (${r.blick})`);
  assert.ok(r.marke, 'Zeichen über dem Ziel');
  assert.ok(r.getroffen, 'Schlag trifft das Ziel');
  assert.ok(r.weiter, 'Sperre springt zum nächsten');
  assert.ok(r.los, 'noch einmal T löst die Sperre');
  assert.equal(await seite.locator('#tLock').count(), 1, 'Ziel-Knopf für das Handy');
  assert.deepEqual(fehler, []);
  await kontext.close();
});

test('Schwierigkeit: im Figurenbauer und in der Pause wählbar, steht im Spielstand, alte Stände sind Normal', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await insSpiel(seite, 'leicht');
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, P = G.player;
    s.save();
    const gesp = JSON.parse(localStorage.getItem('saga-schildmaid-v1')).diff;
    P.inv = 0; const hp0 = P.hp; P.damage(20, null, {}); const leicht = hp0 - P.hp;
    return { gesp, diff: G.diff, leicht, tokens: G.maxTokens };
  });
  assert.equal(r.gesp, 'leicht'); assert.equal(r.diff, 'leicht'); assert.equal(r.leicht, 11, 'auf Leicht trifft es Amy nur halb so hart'); assert.equal(r.tokens, 1);
  await seite.evaluate(() => window.__saga.openPause());
  assert.equal(await seite.textContent('#tDiff'), 'Leicht');
  await seite.click('#tDiff');
  assert.equal(await seite.textContent('#tDiff'), 'Normal');
  await seite.click('#tDiff');
  assert.equal(await seite.textContent('#tDiff'), 'Schwer');
  assert.equal(await seite.evaluate(() => JSON.parse(localStorage.getItem('saga-schildmaid-v1')).diff), 'schwer');
  await kontext.close();
  // alter Stand ohne Feld: Normal
  const k2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await k2.addInitScript(() => {
    if (!sessionStorage.getItem('gesetzt')) { sessionStorage.setItem('gesetzt', '1'); localStorage.setItem('saga-schildmaid-v1', JSON.stringify({ v: 1, name: 'Altheldin', look: { hair: 'blond', skin: '#eac0a0' }, ch: 2, qi: 1, ruhm: 120, chRuhm: 20, runes: [], stats: { kills: 3, time: 100, deaths: 0 }, done: false })); }
  });
  const b = await neueSeite(k2);
  await b.seite.click('#bCont');
  await weiterKlicken(b.seite);
  assert.equal(await b.seite.evaluate(() => [window.__saga.G.diff, window.__saga.G.maxTokens].join()), 'normal,2');
  assert.deepEqual([...fehler, ...b.fehler], []);
  await k2.close();
});

test('Faire Bosse: Hrafn holt sichtbar aus, verschnauft nach der Kombo, taumelt bei zwei Dritteln, auf Leicht gibt es Essen', async () => {
  const kontext = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { seite, fehler } = await neueSeite(kontext);
  await insSpiel(seite, 'leicht');
  const r = await seite.evaluate(() => {
    const s = window.__saga, G = s.G, P = G.player;
    s.setupChapter(4, 0.85); G.lockInput = false; G.q = null;
    for (const e of G.enemies) { e.alive = false; e.remove = true; }
    s.run(2);
    P.place(0, -10, 0); P.hp = P.maxHp = 99999;
    const E = G.spawn('hrafn', 0, -7.6, { alert: true, yaw: Math.PI }); E.cfg = { ...E.cfg, spin: false, block: 0 };
    let aus = 0, ring = false, muede = 0, muedeDmg = 0;
    for (let i = 0; i < 400 && !muede; i++) {
      P.pos.set(0, P.pos.y, -10); s.run(1);
      if (E.act && E.act.kind === 'melee') { aus = Math.max(aus, E.act.wind); ring = ring || !!E.windRing; }
      if (E.tiredT > 0) muede = E.tiredT;
    }
    // in der Pause trifft ein Schlag härter
    const h0 = E.hp; E.damage(100, P, {}); muedeDmg = h0 - E.hp;
    E.tiredT = 0; const h1 = E.hp; E.damage(100, P, {}); const normalDmg = h1 - E.hp;
    // zwei Drittel: taumelt, Essen fällt
    const f0 = G.foods.length;
    E.damage(E.hp - E.maxHp * 0.6, P, {});
    return { aus, ring, muede, muedeDmg, normalDmg, taumel: E.stunT > 0 && E.ph1, essen: G.foods.length > f0 };
  });
  assert.ok(r.aus >= 0.55 * 1.3 - 1e-6, `Hrafn holt auf Leicht lange aus (${r.aus})`);
  assert.ok(r.ring, 'Warnkreis auch beim normalen Schlag');
  assert.ok(r.muede > 1, 'nach der Kombo verschnauft er');
  assert.ok(r.muedeDmg > r.normalDmg, 'erschöpft nimmt er mehr Schaden');
  assert.ok(r.taumel, 'bei zwei Dritteln taumelt er');
  assert.ok(r.essen, 'auf Leicht fällt Essen');
  assert.deepEqual(fehler, []);
  await kontext.close();
});
