// Saga der Schildmaid – Hauptprogramm
import * as THREE from 'three';
import { World, ENV, PL, heightAt } from './world.js';
import { FX } from './fx.js';
import { Sound } from './audio.js';
import { Player, Enemy, NPC, Food, DIFF } from './entities.js';
import { CHAPTERS, QUESTS, SKIP_TEXT, setupNPCs, NAMES, HIDDEN_RUNES, LOG_PILES, buildShip, buildTable } from './quests.js';
import { HERO_STAGE, buildCollectible, buildLogPile } from './models.js';
import { clamp, lerp, angDiff, fmtM } from './util.js';
import { initTouch, touchText } from './touch.js';
import { Sync, normCode, zeigeCode, weiter } from './sync.js';
import { Intro } from './intro.js';
import { Post, AutoQuality } from './post.js';

const $ = (s) => document.querySelector(s);
// Fassung der App: zusammen mit VERSION in sw.js und der Fassung oben in index.html hochzählen (tests/spiel.test.mjs prüft das)
export const FASSUNG = 9;
const SAVE_KEY = 'saga-schildmaid-v1';

// Installieren als App (Chrome/Edge): Das Ereignis kommt früh, deshalb gleich hier abfangen
let installEvt = null;
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvt = e; const b = document.getElementById('instGo'); if (b) b.style.display = 'block'; });
addEventListener('appinstalled', () => { installEvt = null; localStorage.setItem('saga-install-nein', '1'); const b = document.getElementById('bInstall'); if (b) b.style.display = 'none'; });
const BOSSN = { ulfgar: 'Ulfgar Blutbart', hrafn: 'Jarl Hrafn', hrimthurs: 'Hrimthurs' };
const SUGG = ['Amy Eisenfaust', 'Amy Bärenherz', 'Amy die Unbeugsame', 'Freydis', 'Brynhild Sturmaxt', 'Astrid Wolfsblut', 'Sigrid die Große'];
const HAIRS = [['kastanie', '#6a3820'], ['kupfer', '#8e4a24'], ['blond', '#e2c26a'], ['rot', '#b5532a'], ['braun', '#6b4428'], ['schwarz', '#26201c'], ['weiss', '#e8e3da']];
const SKINS = ['#f3d3bd', '#eac0a0', '#d6a07a', '#a86f4a', '#7a4a2e'];
const EYES = [['graublau', '#4f7286'], ['blau', '#3b6a96'], ['grün', '#5b7a4e'], ['braun', '#5a3a22']];
const STYLES = [['locken', 'Lange Locken'], ['braids', 'Zöpfe'], ['long', 'Offen'], ['bun', 'Dutt']];
// Voreinstellung: Amy (lange kastanienbraune Locken, helle Haut, Sommersprossen, graublaue Augen)
const AMY = { hair: 'kastanie', skin: '#f3d3bd', eyes: '#4f7286', style: 'locken', freckles: true };

// ---------------- Laden ----------------
const loadBar = $('#loadbar i'), loadTxt = $('#loadtxt');
const step = (p, t) => new Promise((r) => { loadBar.style.width = p + '%'; if (t) loadTxt.textContent = t; setTimeout(r, 30); });

let renderer, scene, camera, world, fx, sun, hemi, post, aq;
// Grafik: 'auto' passt sich der Bildrate an, 'hoch' und 'niedrig' stehen fest (Pause-Menü)
const GFX_KEY = 'saga-grafik';
let gfxMode = (location.search.match(/gfx=(auto|hoch|niedrig)/) || [])[1] || localStorage.getItem(GFX_KEY) || 'auto';
const GFX_TXT = { auto: 'Automatisch', hoch: 'Hoch', niedrig: 'Niedrig' };
const G = {
  enemies: [], npcs: {}, projectiles: [], foods: [], interacts: [], breakables: [], targets: [], props: {}, timers: [],
  time: 0, hitStop: 0, slowT: 0, slowK: 1,
  // Zeitlupe, z. B. beim letzten Schlag gegen einen Boss
  slowmo(dur, k) { this.slowT = dur; this.slowK = k; },
  // Trefferstopp: das Spiel hält kurz an, damit der Schlag Gewicht hat
  stop(t) { this.hitStop = Math.max(this.hitStop, t); },
  lockInput: false, attackTokens: 0, maxTokens: 2, stats: { kills: 0, time: 0, deaths: 0 },
  ruhm: 0, chRuhm: 0, chapter: 1, qi: 0, q: null, gen: 0, name: 'Amy', look: { ...AMY }, runes: [], done: false, onIsland: false,
  diff: 'normal', lock: null,
};
G.snd = new Sound();

async function boot() {
  await step(8, 'Die Welt wird erschaffen …');
  renderer = new THREE.WebGLRenderer({ canvas: $('#c'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(60, innerWidth / innerHeight, 0.1, 1400);
  post = new Post(renderer, scene, camera); G.post = post;
  G.scene = scene; G.camera = camera;
  hemi = new THREE.HemisphereLight('#d0e8ff', '#55603e', 1.1); scene.add(hemi);
  sun = new THREE.DirectionalLight('#fff0d4', 2.6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.05; sun.shadow.radius = 3;
  scene.add(sun, sun.target);
  scene.fog = new THREE.Fog('#cfe3ee', 90, 420);
  await step(25, 'Berge und Fjorde entstehen …');
  world = new World(scene); G.world = world;
  await step(70, 'Das Dorf erwacht …');
  fx = new FX(scene, camera, document.body); G.fx = fx;
  G.player = new Player(G);
  G.player.setChapter(1, G.look, 0);
  G.player.place(PL.spawn[0], PL.spawn[1], 2.6);
  // Langschiffe
  G.shipHome = buildShip(); G.shipHome.position.set(PL.ship[0], -0.6, PL.ship[1]); G.shipHome.rotation.y = 0.15; scene.add(G.shipHome);
  G.shipIsland = buildShip(); G.shipIsland.position.set(PL.islandShip[0], -0.6, PL.islandShip[1]); G.shipIsland.rotation.y = -2.4; G.shipIsland.visible = false; scene.add(G.shipIsland);
  // Marker
  buildCollectibles();
  applyEnv(1);
  setupNPCs(G, 1);
  await step(95, 'Fast bereit …');
  addEventListener('resize', onResize);
  // Start: Laptop hoch, Handy und Tablet eine Stufe darunter; danach misst das Spiel selbst
  const touchDev = matchMedia('(pointer: coarse)').matches;
  aq = new AutoQuality(gfxMode === 'hoch' ? 2 : gfxMode === 'niedrig' ? 0 : touchDev ? 1 : 2, setGfxLevel);
  setGfxLevel(aq.level);
  bindInput(); bindUI();
  renderer.compile(scene, camera);
  await step(100);
  $('#load').style.display = 'none';
  $('#fassung').textContent = 'Version ' + FASSUNG;
  // Offline: Service Worker hält alle Dateien vor (im Artefakt-Rahmen nicht erlaubt, dann still weiter)
  try { if ('serviceWorker' in navigator && location.protocol.startsWith('http') && !location.search.includes('nosw')) startWorker(); } catch (e) {}
  if (window.SEITE) window.SEITE.laeuft = true;
  showTitle();
  maybeInstall();
  startSync();
  requestAnimationFrame(frame);
}
// ---------------- Neue Fassung ----------------
// Der Service Worker richtet eine neue Fassung im Hintergrund ganz ein und übernimmt dann. Solange das Spiel noch lädt,
// lädt die Seite sofort neu (index.html); läuft es, erst im Titel und ohne offenes Fenster (frame()), nie mitten im Spiel.
let neueDa = false, gesucht = Date.now();
function startWorker() {
  const sw = navigator.serviceWorker;
  sw.addEventListener('controllerchange', async () => {
    // beim ersten Besuch übernimmt der Worker mit derselben Fassung, die schon läuft: dann nichts tun
    try { neueDa = (await caches.keys()).some((k) => +(/^saga-s(\d+)$/.exec(k) || [])[1] > FASSUNG); } catch (e) {}
  });
  sw.register('./sw.js').catch(() => {});
  // Am Handy bleibt das Spiel tagelang im Speicher: beim Zurückkommen nachsehen, höchstens alle zehn Minuten
  const suche = () => {
    if (document.hidden || Date.now() - gesucht < 600000) return;
    gesucht = Date.now();
    sw.getRegistration().then((r) => r && r.update()).catch(() => {});
  };
  document.addEventListener('visibilitychange', suche);
  addEventListener('online', suche);
}
function neuLaden() {
  neueDa = false;
  loadBar.style.width = '5%'; loadTxt.textContent = 'Eine neue Version ist da …'; $('#load').style.display = '';
  location.reload();
}
// Abgleich beim Start, beim Zurückkommen in die App und wenn das Netz wiederkommt
async function startSync() {
  syncInfo();
  const m = location.hash.match(/code=([A-Za-z0-9-]+)/);
  if (m) {
    history.replaceState(null, '', location.pathname + location.search);
    const c = normCode(m[1]);
    if (c && c !== sync.code) {
      if (!sync.code && !loadSave()) { sync.code = c; }
      else { openSync(); $('#syncIn').value = zeigeCode(c); await verbinden(c, true); }
    }
  } else if (isStandalone() && !sync.code && !loadSave() && !localStorage.getItem('saga-sync-gefragt')) {
    // frisch installierte App (eigener Speicher auf dem iPhone): nach dem Code fragen
    localStorage.setItem('saga-sync-gefragt', '1');
    openSync('Hast du schon auf einem anderen Gerät gespielt? Dann gib unten den Code von dort ein.');
  }
  // alter Spielstand ohne Code (vor Version 5): jetzt einen Code bekommen und hochladen
  if (sync.aktiv && loadSave()) sync.sichereCode();
  await sync.abgleichen();
  addEventListener('online', () => sync.abgleichen());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { if (state === 'play') save(); sync.jetzt(); } else sync.abgleichen(); });
  setInterval(() => { if (sync.offen || sync.status === 'offline') sync.abgleichen(); }, 60000);
}

function onResize() { renderer.setSize(innerWidth, innerHeight); post.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); }
// Grafikstufe 2 (hoch) bis 0 (niedrig): Auflösung, Schatten, Gras, Nachbearbeitung
function setGfxLevel(l) {
  const pr = l >= 2 ? 1.5 : l === 1 ? 1.25 : 1;
  renderer.setPixelRatio(Math.min(devicePixelRatio, pr));
  sun.castShadow = l > 0;
  const ms = l >= 2 ? 2048 : 1024;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  sun.shadow.radius = l >= 2 ? 3 : 2;
  if (world.setGrass) world.setGrass(l);
  post.setLevel(l);
  onResize();
  const b = $('#tGfx'); if (b) { b.textContent = GFX_TXT[gfxMode] + (gfxMode === 'auto' ? ' · ' + ['niedrig', 'mittel', 'hoch'][l] : ''); b.classList.toggle('on', l > 0); }
}

// ---------------- Umgebung ----------------
function applyEnv(ch) {
  const e = ENV[ch];
  world.setSkyColors(e.top, e.hor);
  post.grade(ch);
  scene.fog.color.set(e.fog); scene.fog.near = e.near; scene.fog.far = e.far;
  sun.color.set(e.sun); sun.intensity = e.sunI;
  hemi.color.set(e.sky); hemi.groundColor.set(e.gnd); hemi.intensity = e.hemiI;
  G.sunDir = new THREE.Vector3(...e.dir).normalize();
  const winter = ch === 5;
  world.setWinter(winter); world.setWinterTrees(winter); fx.setSnow(winter);
  world.setCloudColor(ch === 4 ? '#b8c0c6' : ch === 3 ? '#ffd8bc' : '#ffffff');
}

// ---------------- Sammelobjekte ----------------
function buildCollectibles() {
  G.collect = HIDDEN_RUNES.map(([x, z], i) => {
    const c = buildCollectible(); c.g.position.set(x, heightAt(x, z), z); scene.add(c.g);
    return { i, x, z, c, got: false };
  });
}
function refreshCollectibles() { for (const c of G.collect) { c.got = G.runes.includes(c.i); c.c.g.visible = !c.got; } }

// ---------------- G-Funktionen ----------------
G.after = (t, fn) => G.timers.push({ t, fn });
G.emit = (evt, data) => {
  if (evt === 'kill') {
    for (const a of G.amb || []) if (a.list && a.list.includes(data)) a.left--;
    if (G.q && G.q.def.onKill && !G.q.done) G.q.def.onKill(G, G.q, data);
  }
};
G.spawn = (type, x, z, o = {}) => { const e = new Enemy(G, type, x, z, o); G.enemies.push(e); return e; };
G.clearTag = (tag) => { G.enemies = G.enemies.filter((e) => { if (e.tag === tag) { e.dispose(); return false; } return true; }); };
G.aliveTag = (tag) => G.enemies.filter((e) => e.tag === tag && e.alive).length;
G.spawnFood = (x, z) => G.foods.push(new Food(G, x, z));
G.addNPC = (id, name, look, x, z, yaw, o = {}) => { if (G.npcs[id]) G.removeNPC(id); const n = new NPC(G, id, name, look, x, z, yaw, o); G.npcs[id] = n; return n; };
G.removeNPC = (id) => { const n = G.npcs[id]; if (n) { n.dispose(); delete G.npcs[id]; } };
G.addProp = (id, obj) => { G.removeProp(id); scene.add(obj); G.props[id] = obj; };
G.removeProp = (id) => { const o = G.props[id]; if (o) { scene.remove(o); delete G.props[id]; } };
G.addInteract = (o) => { G.removeInteract(o.id); G.interacts.push(o); };
G.removeInteract = (id) => { G.interacts = G.interacts.filter((i) => i.id !== id); };
G.addTarget = (t) => { t.alive = true; G.targets.push(t); };
G.removeTarget = (id) => { G.targets = G.targets.filter((t) => t.id !== id); };
G.addBreakable = (b) => { b.alive = true; G.breakables.push(b); };
G.removeBreakable = (id) => { G.breakables = G.breakables.filter((b) => b.id !== id); };
G.setMarker = (x, z) => { G.marker = { type: 'pos', x, z }; };
G.markNPC = (id) => { G.marker = { type: 'npc', id }; };
G.markTag = (tag) => { G.marker = { type: 'tag', tag }; };
G.music = (mood) => { if (!G.snd.ctx) return; const m = mood === 'calm' && G.chapter === 5 ? 'winter' : mood; if (G.curMusic === m) return; G.curMusic = m; G.snd.startMusic(m); };
G.boss = (e) => { G.bossE = e; $('#boss').style.display = e ? 'block' : 'none'; if (e) $('#bossN').textContent = e.cfg.name; };
G.canEnter = (x, z) => {
  if (G.onIsland) return true;
  const ch = G.chapter, msg = (t) => { if (G.time - (G.lastGate || -9) > 3) { G.lastGate = G.time; G.toast(t); } };
  if (ch === 1 && Math.hypot(x, z) > 96) { msg('Mutter ruft: »{name}! Nicht so weit weg vom Dorf!«'); return false; }
  if (ch === 2 && (x > 128 || z < -232)) { msg('Torvald: »Dort draußen ist es noch zu gefährlich für dich.«'); return false; }
  if ((ch === 3 || ch === 4) && Math.hypot(x - PL.arena[0], z - PL.arena[1]) < 80 && heightAt(x, z) > 32) { msg('Der Pass zum Jötunfjell ist tief verschneit.'); return false; }
  return true;
};
G.toIsland = (on) => {
  G.onIsland = on;
  G.shipIsland.visible = on; G.shipHome.visible = !on;
  if (on) G.player.place(PL.beach[0] + 2, PL.beach[1] - 2, -0.8); else G.player.place(3, 96, Math.PI);
  camYaw = G.player.yaw;
};
G.ui = { toast: (t, c) => G.toast(t, c), hurtFlash: () => { const h = $('#hurt'); h.style.transition = 'none'; h.style.opacity = '1'; requestAnimationFrame(() => { h.style.transition = 'opacity .45s'; h.style.opacity = '0'; }); } };
G.toast = (text, cls = '') => {
  const box = $('#toasts');
  while (box.children.length > 3) box.firstChild.remove();
  const d = document.createElement('div'); d.className = 'toast ' + cls; d.textContent = fill(text);
  box.appendChild(d); setTimeout(() => d.remove(), cls === 'big' ? 3400 : 2600);
};
let hintT = 0;
G.hint = (t) => { const h = $('#hint'); h.textContent = fill(t); h.style.display = 'block'; hintT = 9; };
G.objective = (text, n, goal) => {
  const o = $('#qO');
  o.textContent = n === undefined || n === null ? fill(text) : `${fill(text)} (${n}/${goal})`;
  // Zähler springt sichtbar, wenn er hochgeht
  if (n > 0) { o.classList.remove('puls'); void o.offsetWidth; o.classList.add('puls'); }
};
const fill = (s) => { s = String(s).replaceAll('{name}', G.name); return touch && touch.on ? touchText(s) : s; };

G.addRuhm = (n, label, pos) => {
  if (n > 0) {
    G.ruhm += n; G.chRuhm += n;
    G.toast(`+${n} Ruhm${label ? ' · ' + label : ''}`, 'ruhm'); G.snd.ruhm();
    if (pos) fx.number(new THREE.Vector3(pos.x, pos.y + 2, pos.z), `+${n} Ruhm`, 'ruhm');
  } else if (label) G.toast(label, 'ruhm');
  updateGrowth();
};
function updateGrowth() {
  const goal = CHAPTERS[G.chapter].goal;
  G.player.setProgress(G.chRuhm / goal);
  if (G.player.hT - (G.lastAnnH || 0) >= 0.01) {
    if (G.lastAnnH) { G.toast(`Du wächst! Jetzt ${fmtM(G.player.hT)}`); G.snd.grow(); fx.sparkle(G.player.pos.clone().setY(G.player.pos.y + G.player.h), '#ffe08a', 20); }
    G.lastAnnH = G.player.hT;
  }
}

// ---------------- Dialoge ----------------
const dlg = { queue: [], cur: null, i: 0, shown: 0, full: '' };
G.say = (lines, cb) => {
  dlg.queue.push({ lines, cb });
  if (!dlg.cur) nextDialog();
};
function nextDialog() {
  dlg.cur = dlg.queue.shift() || null;
  if (!dlg.cur) { $('#dlg').style.display = 'none'; updateLock(); return; }
  dlg.i = 0; showLine(); updateLock();
}
function showLine() {
  const [who, text] = dlg.cur.lines[dlg.i];
  const el = $('#dlg'); el.style.display = 'block';
  el.classList.toggle('narr', who === 'narr');
  $('#dWho').textContent = who === 'hero' ? G.name : NAMES[who] || BOSSN[who] || who;
  dlg.full = fill(text); dlg.shown = 0; $('#dTxt').textContent = '';
  const n = G.npcs[who]; if (n) n.talkT = Math.min(3, 0.6 + dlg.full.length * 0.03);
}
function advanceDialog() {
  if (!dlg.cur) return;
  if (dlg.shown < dlg.full.length) { dlg.shown = dlg.full.length; $('#dTxt').textContent = dlg.full; return; }
  G.snd.ui();
  dlg.i++;
  if (dlg.i >= dlg.cur.lines.length) { const cb = dlg.cur.cb; dlg.cur = null; $('#dlg').style.display = 'none'; if (cb) cb(); if (!dlg.cur) nextDialog(); }
  else showLine();
}
let miniOn = null;
function updateLock() { G.lockInput = !!dlg.cur || !!miniOn || G.cardOn || G.player.dead || G.fading; }

// ---------------- Minispiel ----------------
G.minigame = (o, cb) => {
  const c = 0.25 + Math.random() * 0.5;
  miniOn = { ...o, c, t: 0, cb };
  $('#mTitle').textContent = o.title || 'Steinheben';
  $('#mZone').style.left = (c - o.zone / 2) * 100 + '%'; $('#mZone').style.width = o.zone * 100 + '%';
  $('#mini').style.display = 'block'; updateLock();
};
function stopMini() {
  const m = miniOn; if (!m) return;
  const p = Math.abs(((m.t * m.speed) % 2) - 1);
  const ok = Math.abs(p - m.c) <= m.zone / 2 + 0.01;
  miniOn = null; $('#mini').style.display = 'none'; updateLock();
  m.cb(ok);
}

// ---------------- Überblendungen ----------------
G.fade = (mid, text, end) => {
  G.fading = true; updateLock();
  $('#fadeT').textContent = text ? fill(text) : ''; $('#fade').classList.add('on');
  setTimeout(() => { mid && mid(); setTimeout(() => { $('#fade').classList.remove('on'); setTimeout(() => { G.fading = false; updateLock(); end && end(); }, 700); }, 1500); }, 750);
};
function showCard(ch, skipText, mid, end) {
  G.cardOn = true; updateLock();
  const c = $('#card');
  $('#cSkip').textContent = skipText || '';
  $('#cNum').textContent = 'KAPITEL ' + ch;
  $('#cTitle').textContent = CHAPTERS[ch].title;
  $('#cSub').textContent = CHAPTERS[ch].sub;
  $('#cAge').textContent = `${G.name} ist ${HERO_STAGE[ch].age} Jahre alt.`;
  c.classList.add('on'); requestAnimationFrame(() => c.classList.add('vis'));
  G.snd.horn();
  setTimeout(() => { mid && mid(); }, 900);
  setTimeout(() => { c.classList.remove('vis'); setTimeout(() => { c.classList.remove('on'); G.cardOn = false; updateLock(); end && end(); }, 800); }, 4200);
}

// ---------------- Kapitel & Aufgaben ----------------
function clearWorld() {
  for (const e of G.enemies) e.dispose(); G.enemies = []; G.attackTokens = 0; G.hitStop = 0; G.slowT = 0;
  for (const p of G.projectiles) p.kill(); G.projectiles = [];
  for (const f of G.foods) f.kill(); G.foods = [];
  for (const id of Object.keys(G.props)) G.removeProp(id);
  G.interacts = []; G.targets = []; G.breakables = []; G.marker = null; G.boss(null);
  G.world.col.list.filter((c) => c.tag === 'quest').forEach((c) => (c.on = false));
}
function setupChapter(ch, prog = 0) {
  G.lock = null;
  clearWorld();
  G.chapter = ch;
  G.player.setChapter(ch, G.look, prog);
  G.lastAnnH = G.player.hT;
  applyEnv(ch);
  setupNPCs(G, ch);
  G.onIsland = false; G.shipHome.visible = true; G.shipIsland.visible = false;
  setupAmbient(ch);
  if (ch === 1) setupLogs();
  $('#raB').style.display = ch >= 3 ? 'block' : 'none';
  $('#qCh').textContent = `Kapitel ${ch} · ${CHAPTERS[ch].title}`;
  refreshCollectibles();
  G.curMusic = null; G.music('calm');
}
function setupLogs() {
  LOG_PILES.forEach(([x, z], i) => {
    const l = buildLogPile(); l.g.position.set(x, heightAt(x, z), z); l.g.rotation.y = i; G.addProp('log' + i, l.g);
    let hp = 14;
    G.addBreakable({ id: 'log' + i, x, z, r: 0.9, hit: (d) => {
      hp -= d; G.snd.wood(); fx.burst(l.g.position.clone().setY(l.g.position.y + 0.5), '#c9a26a', 8, 2.5, 0.1, 0.6);
      if (hp <= 0) { G.removeBreakable('log' + i); G.removeProp('log' + i); G.addRuhm(4, 'Feuerholz gehackt', l.g.position); }
    } });
  });
}
function startQuest(i) {
  const list = QUESTS[G.chapter];
  G.qi = i;
  if (i >= list.length) return;
  const def = list[i];
  const q = { def }; q.finish = () => completeQuest(q);
  G.q = q;
  $('#qT').textContent = def.title; G.objective('');
  G.marker = null;
  def.start(G, q);
}
function completeQuest(q) {
  if (q.done) return; q.done = true;
  const def = q.def;
  def.cleanup && def.cleanup(G, q);
  def.finishHook && def.finishHook(G);
  G.marker = null; G.objective('Aufgabe erfüllt');
  G.addRuhm(def.ruhm, 'Aufgabe erfüllt: ' + def.title);
  G.qi++;
  const list = QUESTS[G.chapter];
  if (G.qi < list.length) { save(); G.after(1.4, () => { if (G.q === q) startQuest(G.qi); }); }
  else if (G.chapter < 5) G.after(1.6, () => nextChapter());
  else G.after(1.5, () => ending());
}
function nextChapter() {
  const ch = G.chapter + 1;
  G.ruhmPrev = G.ruhm;
  G.chRuhm = 0; G.qi = 0; G.q = null;
  showCard(ch, SKIP_TEXT[ch], () => {
    setupChapter(ch, 0);
    G.player.place(PL.spawn[0], PL.spawn[1] + 1, Math.PI); camYaw = Math.PI; camPitch = 0.22;
    save();
  }, () => startQuest(0));
}
function placeAtCheckpoint() {
  const def = QUESTS[G.chapter][G.qi];
  if (!def) { G.player.place(PL.spawn[0], PL.spawn[1], 2.6); return; }
  if (def.island) { G.onIsland = true; G.shipIsland.visible = true; G.shipHome.visible = false; }
  else { G.onIsland = false; G.shipIsland.visible = false; G.shipHome.visible = true; }
  G.player.place(def.cp[0], def.cp[1], G.player.yaw);
  camYaw = G.player.yaw;
}

// Umherstreifende Gegner (Bonus-Ruhm)
const AMB = [
  { ch: [2, 3, 4], type: 'wolf', x: -40, z: -118, n: 3 },
  { ch: [2, 3, 4], type: 'wolf', x: -128, z: -132, n: 3 },
  { ch: [2, 3, 4], type: 'wolf', x: 66, z: -150, n: 2 },
  { ch: [3, 4], type: 'bandit', x: 96, z: -46, n: 2, mix: 'archer' },
  { ch: [3, 4], type: 'bandit', x: -96, z: -102, n: 3 },
  { ch: [5], type: 'draugr', x: -40, z: -118, n: 2 },
  { ch: [5], type: 'wolf', x: -128, z: -132, n: 3, cfg: { hp: 160, dmg: 20, name: 'Eiswolf', build: undefined } },
  { ch: [5], type: 'draugr', x: 62, z: -152, n: 2 },
  { ch: [5], type: 'draugr', x: 150, z: -70, n: 2 },
  { ch: [5], type: 'draugr', x: -90, z: -60, n: 2 },
];
function setupAmbient(ch) {
  G.amb = AMB.filter((a) => a.ch.includes(ch)).map((a) => ({ ...a, list: [], left: 0, t: 0 }));
}
function updateAmbient(dt) {
  if (G.onIsland) return;
  const P = G.player.pos;
  for (const a of G.amb) {
    a.t -= dt;
    if (a.left > 0 || a.t > 0) continue;
    if (Math.hypot(P.x - a.x, P.z - a.z) < 65) continue;
    a.list = [];
    for (let i = 0; i < a.n; i++) {
      const type = a.mix && i === a.n - 1 ? a.mix : a.type;
      const o = { tag: 'amb', leash: 40 };
      const e = G.spawn(type, a.x + Math.cos(i * 2.1) * 4, a.z + Math.sin(i * 2.1) * 4, o);
      if (a.cfg) { e.maxHp = e.hp = a.cfg.hp; e.cfg.dmg = a.cfg.dmg; e.cfg.name = a.cfg.name; }
      a.list.push(e);
    }
    a.left = a.n; a.t = 100;
  }
}

// ---------------- Tod & Ende ----------------
G.onPlayerDeath = () => {
  G.snd.death(); G.stats.deaths++; updateLock();
  setTimeout(() => { releaseMouse(); $('#death').classList.add('on'); }, 1600);
};
function revive() {
  $('#death').classList.remove('on');
  const P = G.player;
  P.dead = false; P.deadT = 0; P.hp = P.maxHp; P.stamina = 100; P.act = null; P.inv = 2;
  placeAtCheckpoint();
  for (const e of G.enemies) {
    e.act = null; e.clearRing(); e.jump = 0;
    if (e.isBoss && e.alive) { e.hp = Math.min(e.maxHp, e.hp + e.maxHp * 0.35); e.pos.copy(e.home); e.alert = false; }
  }
  G.attackTokens = 0; G.hitStop = 0; G.slowT = 0;
  G.clearTag('hilfe');
  updateLock(); grabMouse();
}
function ending() {
  G.done = true; save();
  G.fade(() => {
    clearWorld(); setupNPCs(G, 5); G.amb = [];
    const ring = [['eirik', -4, -24.5], ['torvald', -6.5, -21], ['ragnhild', -5, -18], ['brokk', -8.5, -16], ['bjorn', -3, -12.5], ['gunnhild', 2, -11], ['ulf', 6, -11.5], ['groa', 8.5, -14], ['v1', -9.5, -20], ['v2', -10.5, -12.5], ['v3', 9, -19], ['v4', 4, -26]];
    for (const [id, x, z] of ring) { const n = G.npcs[id]; if (n) { n.moveTo(x, z); n.baseYaw = Math.atan2(0 - x, -22.5 - z); n.play('cheer', 1.6, true); } }
    for (const [x, z, r] of [[-7, -14, 0.4], [7, -14, -0.4]]) { const t = buildTable(); t.position.set(x, heightAt(x, z), z); t.rotation.y = r; G.addProp('table' + x, t); }
    G.player.place(0, -22.5, 0.4);
    camYaw = -2.62; camPitch = 0.16;
    G.marker = null; $('#qT').textContent = 'Das Fest'; G.objective('Feiere mit dem Dorf');
  }, 'Am Abend im Dorf …', () => {
    G.say([['eirik', 'Hebt die Hörner! Auf {name}, die Bezwingerin des Frostriesen!'], ['narr', 'Das ganze Dorf jubelt. Die Hörner klingen bis über den Fjord.'], ['torvald', 'Weißt du noch, wie du mit sechs Jahren gegen die Übungspuppen gekämpft hast? Ich habe es immer gesagt.'], ['torvald', 'Eines Tages wirst du größer sein als ich. Und jetzt schau dich an: zwei Meter Schildmaid!'], ['ragnhild', 'Mein kleines Mädchen … gar nicht mehr so klein.'], ['narr', 'Und so wurde die Saga von {name} gesungen, an jedem Feuer im ganzen Norden. Noch heute erzählt man sie.']], () => {
      G.player.startAct('cheer', 1.6); G.snd.victory();
      setTimeout(showEnd, 1800);
    });
  });
}
function showEnd() {
  releaseMouse();
  $('#eTitle').textContent = 'Die Saga von ' + G.name;
  $('#eDed').textContent = 'Vom Holzschwert bis zum Frostriesen – eine echte Legende des Nordens.';
  const t = Math.round(G.stats.time / 60);
  $('#eStats').innerHTML = [[fmtM(G.player.hT), 'Größe am Ende'], [String(G.ruhm), 'Ruhm gesammelt'], [String(G.stats.kills), 'Gegner bezwungen'], [`${G.runes.length}/${HIDDEN_RUNES.length}`, 'Verborgene Runen'], [`${t} min`, 'Spielzeit'], [String(G.stats.deaths), 'Ausflüge nach Walhall']].map(([b, s]) => `<div><b>${b}</b><span>${s}</span></div>`).join('');
  $('#end').classList.add('on'); state = 'end';
}
function freeRoam() {
  $('#end').classList.remove('on'); state = 'play';
  G.q = null; $('#qT').textContent = 'Freies Spiel'; G.objective(`Finde alle verborgenen Runensteine (${G.runes.length}/${HIDDEN_RUNES.length})`);
  setupAmbient(5);
  grabMouse();
}

// ---------------- Speichern ----------------
let memSave = null;
// gen: wann diese Saga begonnen wurde (neuere Saga ersetzt die alte auf allen Geräten), alte Spielstände: 0
function saveData() { return { v: 1, name: G.name, look: G.look, ch: G.chapter, qi: G.qi, ruhm: G.ruhm, chRuhm: G.chRuhm, runes: G.runes, stats: G.stats, done: G.done, gen: G.gen || 0, diff: G.diff }; }
// Schwierigkeit: Leicht / Normal / Schwer (alte Spielstände ohne Feld = Normal)
function setDiff(d) {
  G.diff = DIFF[d] ? d : 'normal'; G.maxTokens = DIFF[G.diff].tokens;
  const b = $('#tDiff'); if (b) b.textContent = DIFF[G.diff].name;
  document.querySelectorAll('#diffCh .chip').forEach((c) => c.classList.toggle('sel', c.dataset.d === G.diff));
}
// Browser um dauerhaften Speicher bitten, damit der Spielstand nicht weggeräumt wird
let persistAsked = false;
function askPersist() { if (persistAsked) return; persistAsked = true; try { navigator.storage && navigator.storage.persist && navigator.storage.persist().catch(() => {}); } catch (e) {} }
function save() { memSave = saveData(); try { localStorage.setItem(SAVE_KEY, JSON.stringify(memSave)); } catch (e) {} sync.gespeichert(); }
function writeSave(s) { memSave = s; try { localStorage.setItem(SAVE_KEY, JSON.stringify(s)); } catch (e) {} }
function loadSave() { try { const s = localStorage.getItem(SAVE_KEY); if (s) return JSON.parse(s); } catch (e) {} return memSave; }

// ---------------- Auf allen Geräten (Abgleich über Supabase) ----------------
const sync = new Sync({ lesen: loadSave, fassung: FASSUNG, neuerStand: (w, ablehnen) => neuerStand(w, ablehnen) });
G.sync = sync;
const kurz = (s) => (s ? (s.done ? `${s.name} · Saga vollendet` : `${s.name} · Kapitel ${s.ch}: ${CHAPTERS[s.ch] ? CHAPTERS[s.ch].title : ''}`) : '');
// Fragefenster mit mehreren Knöpfen; liefert die Nummer des gedrückten Knopfs
function frage(titel, text, knoepfe) {
  return new Promise((ok) => {
    $('#frageH').textContent = titel; $('#frageT').textContent = text;
    const b = $('#frageB'); b.innerHTML = '';
    knoepfe.forEach((k, i) => {
      const e = document.createElement('button'); e.className = 'btn' + (i === 0 ? ' main' : ''); e.textContent = k;
      e.onclick = () => { $('#frage').classList.remove('on'); ok(i); }; b.appendChild(e);
    });
    $('#frage').classList.add('on');
  });
}
// ein anderes Gerät ist weiter
async function neuerStand(w, ablehnen) {
  if (state === 'title' || state === 'loading' || state === 'create' || state === 'intro') {
    writeSave(w);
    if (state === 'title') { showTitle(); G.toast('Spielstand vom anderen Gerät geholt: ' + kurz(w)); }
    syncInfo();
    return;
  }
  const i = await frage('Auf einem anderen Gerät bist du weiter', `Dort steht: ${kurz(w)}. Dort weiterspielen? Was du hier seit dem letzten Abgleich gespielt hast, fällt dann weg.`, ['Dort weiterspielen', 'Hier bleiben']);
  if (i === 0) { writeSave(w); suppressPause = true; location.reload(); }
  else ablehnen();
}
function syncInfo() {
  const el = $('#syncInfo'); if (!el) return;
  const c = sync.code;
  if (!sync.aktiv) el.textContent = 'Abgleich ist aus';
  else if (!c) el.textContent = 'Handy, iPad und Laptop mit einem Spielstand';
  else if (sync.status === 'offline') el.textContent = `Code ${zeigeCode(c)} · gerade kein Netz, wird später abgeglichen`;
  else if (sync.zuletzt) el.textContent = `Code ${zeigeCode(c)} · abgeglichen ${new Date(sync.zuletzt).toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })} Uhr`;
  else el.textContent = `Code ${zeigeCode(c)}`;
  if ($('#sync').classList.contains('on')) syncDialog();
}
sync.onStatus = () => syncInfo();
const syncLink = (c) => location.origin + location.pathname + '#code=' + c;
function syncDialog() {
  const c = sync.sichereCode();
  $('#syncCode').textContent = zeigeCode(c);
  $('#syncLink').textContent = syncLink(c);
  $('#syncStand').textContent = sync.status === 'offline' ? 'Gerade kein Netz – abgeglichen wird, sobald es wieder da ist.' : sync.zuletzt ? 'Zuletzt abgeglichen: ' + new Date(sync.zuletzt).toLocaleString('de-DE', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' }) + ' Uhr' : 'Noch nicht abgeglichen';
}
function openSync(msg = '') { syncDialog(); $('#syncMsg').textContent = msg; $('#sync').classList.add('on'); }
// anderen Code auf diesem Gerät nutzen; bei zwei verschiedenen Sagas wird gefragt
async function verbinden(code, still = false) {
  const msg = (t) => { $('#syncMsg').textContent = t; };
  if (!code) { msg('Der Code hat 12 Zeichen, zum Beispiel K7QM-XR4P-2HTB.'); return false; }
  if (code === sync.code) { msg('Dieses Gerät nutzt den Code schon.'); return true; }
  let wolke;
  try { msg('Verbinde …'); wolke = await sync.pruefen(code); } catch (e) { msg('Kein Netz. Versuch es gleich noch einmal.'); return false; }
  const lokal = loadSave();
  if (!wolke) {
    if (!still) { const i = await frage('Unter diesem Code ist noch keine Saga', 'Trotzdem verbinden? Dann wird die Saga von diesem Gerät dort gespeichert.', ['Verbinden', 'Abbrechen']); if (i) { msg(''); return false; } }
    sync.code = code; await sync.jetzt(true); msg('Verbunden.'); syncInfo(); return true;
  }
  // gleiche Saga (gleicher Beginn, gleicher Name): Fortschritt entscheidet; sonst fragen
  let nimmWolke = !lokal || weiter(wolke, lokal);
  if (lokal && ((lokal.gen || 0) !== (wolke.gen || 0) || lokal.name !== wolke.name)) {
    const i = await frage('Welche Saga willst du behalten?', `Unter dem Code: ${kurz(wolke)}. Auf diesem Gerät: ${kurz(lokal)}. Die andere wird ersetzt.`, ['Die unter dem Code', 'Die von diesem Gerät', 'Abbrechen']);
    if (i === 2) { msg(''); return false; }
    nimmWolke = i === 0;
    if (!nimmWolke) { lokal.gen = Date.now(); writeSave(lokal); if (state !== 'title') G.gen = lokal.gen; }
  }
  sync.code = code;
  if (nimmWolke) {
    writeSave(wolke);
    if (state !== 'title') { suppressPause = true; location.reload(); return true; }
    showTitle();
    msg('Verbunden. Saga geholt: ' + kurz(wolke));
  } else { await sync.jetzt(true); msg('Verbunden. Die Saga von diesem Gerät gilt jetzt überall.'); }
  syncInfo();
  return true;
}
try { window.claude?.hot?.snapshot(() => (state === 'play' || state === 'pause' ? { save: saveData() } : { save: loadSave() })); } catch (e) {}
const hotStart = (data) => { if (data && data.save) memSave = data.save; };
try { if (window.claude?.hot?.ready) window.claude.hot.ready(hotStart); else hotStart(window.claude?.hot?.data); } catch (e) {}

// ---------------- Eingabe ----------------
const keys = new Set(), pressed = new Set();
let locked = false, fallbackMouse = false, suppressPause = false, sens = 1, invY = false, zoom = 1, lastMouse = 0;
let camYaw = 0, camPitch = 0.28;
let touch = null;
function grabMouse() {
  if (fallbackMouse || (touch && touch.on)) return;
  const c = $('#c');
  try {
    const r = c.requestPointerLock && c.requestPointerLock();
    if (r && r.catch) r.catch(() => { fallbackMouse = true; G.toast('Maus kann nicht gefangen werden – bewege die Maus oder nutze die Pfeiltasten.'); });
  } catch (e) { fallbackMouse = true; }
}
function releaseMouse() { suppressPause = true; try { document.exitPointerLock && document.exitPointerLock(); } catch (e) {} setTimeout(() => (suppressPause = false), 300); }
function bindInput() {
  addEventListener('keydown', (e) => {
    if (e.target && e.target.tagName === 'INPUT') return;
    if (['Space', 'Tab', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
    if (!e.repeat) pressed.add(e.code);
    keys.add(e.code);
    if (state === 'intro' && intro && ['Escape', 'Enter', 'Space'].includes(e.code)) intro.skip();
    if (e.code === 'Escape' && !locked) { if (state === 'play') openPause(); else if (state === 'pause') resume(); }
    if (e.code === 'KeyM' && (state === 'play' || state === 'pause')) toggleMusic();
  });
  addEventListener('keyup', (e) => keys.delete(e.code));
  addEventListener('blur', () => keys.clear());
  const c = $('#c');
  const canvasDown = (e) => {
    G.snd.init();
    if (state !== 'play') return;
    if (!locked && !fallbackMouse) { grabMouse(); if (!dlg.cur && !miniOn) return; }
    pressed.add('M' + e.button); keys.add('M' + e.button);
  };
  c.addEventListener('mousedown', canvasDown);
  touch = initTouch({
    keys, pressed,
    look: (dx, dy) => { camYaw -= dx * 0.0065 * sens; camPitch = clamp(camPitch + dy * 0.0055 * sens * (invY ? -1 : 1), -0.45, 1.15); lastMouse = G.time; },
    tap: () => { G.snd.init(); if (state !== 'play') return true; if (dlg.cur) { advanceDialog(); return true; } if (miniOn) { stopMini(); return true; } return false; },
    pause: () => openPause(),
    mouse: (e) => canvasDown(e),
    onEnable: () => { if (gfxMode === 'auto' && aq.level > 1) aq.set(1); },
  });
  addEventListener('mouseup', (e) => keys.delete('M' + e.button));
  c.addEventListener('contextmenu', (e) => e.preventDefault());
  $('#dlg').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); advanceDialog(); });
  $('#mini').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); stopMini(); });
  addEventListener('mousemove', (e) => {
    if (state !== 'play') return;
    if (locked || fallbackMouse) {
      camYaw -= e.movementX * 0.0024 * sens;
      camPitch = clamp(camPitch + e.movementY * 0.0024 * sens * (invY ? -1 : 1), -0.45, 1.15);
      lastMouse = G.time;
    }
  });
  c.addEventListener('wheel', (e) => { zoom = clamp(zoom + Math.sign(e.deltaY) * 0.08, 0.65, 1.6); }, { passive: true });
  document.addEventListener('pointerlockchange', () => {
    locked = document.pointerLockElement === $('#c');
    $('#cross').style.display = locked ? 'block' : 'none';
    if (!locked && state === 'play' && !suppressPause && !G.player.dead) openPause();
  });
  document.addEventListener('pointerlockerror', () => { fallbackMouse = true; G.toast('Maus kann nicht gefangen werden – bewege die Maus oder nutze die Pfeiltasten.'); });
}
const down = (...c) => c.some((k) => keys.has(k));
const hit = (...c) => c.some((k) => pressed.has(k));

// ---------------- Menüs ----------------
let state = 'loading';
function showTitle() {
  state = 'title';
  $('#hud').classList.remove('on');
  ['#create', '#pause', '#end', '#death', '#help'].forEach((s) => $(s).classList.remove('on'));
  $('#title').classList.add('on');
  const s = loadSave();
  if (s) { $('#bCont').style.display = 'block'; $('#contInfo').textContent = s.done ? `${s.name} · Saga vollendet` : `${s.name} · Kapitel ${s.ch}: ${CHAPTERS[s.ch].title}`; }
  else $('#bCont').style.display = 'none';
  G.player.setChapter(1, G.look, 0); G.player.place(PL.spawn[0], PL.spawn[1], 2.6);
}
function bindUI() {
  // eine neue Saga ersetzt die alte – auch auf den anderen Geräten, darum erst fragen
  const neuFragen = async () => {
    const s = loadSave(); if (!s) return true;
    const i = await frage('Neue Saga beginnen?', `Deine Saga „${kurz(s)}“ wird ersetzt${sync.code ? ', auch auf deinen anderen Geräten' : ''}.`, ['Ja, neu beginnen', 'Abbrechen']);
    return i === 0;
  };
  $('#bNew').onclick = async () => { G.snd.init(); if (await neuFragen()) openCreate(); };
  $('#bNew2').onclick = async () => { if (await neuFragen()) { $('#end').classList.remove('on'); openCreate(); } };
  $('#bSync').onclick = () => openSync();
  $('#bSync2').onclick = () => openSync();
  $('#syncZu').onclick = () => $('#sync').classList.remove('on');
  $('#syncGo').onclick = () => verbinden(normCode($('#syncIn').value));
  $('#syncIn').onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') verbinden(normCode($('#syncIn').value)); };
  $('#syncTeilen').onclick = async () => {
    const url = syncLink(sync.sichereCode());
    try { if (navigator.share) { await navigator.share({ title: 'Saga der Schildmaid', text: 'Meine Saga – auf diesem Gerät weiterspielen:', url }); return; } } catch (e) { if (e && e.name === 'AbortError') return; }
    try { await navigator.clipboard.writeText(url); $('#syncMsg').textContent = 'Link kopiert. Schick ihn dir selbst, z. B. per Nachricht, und öffne ihn auf dem anderen Gerät.'; } catch (e) { $('#syncMsg').textContent = 'Schreib dir den Code oben ab und gib ihn auf dem anderen Gerät ein.'; }
  };
  $('#bCont').onclick = () => { G.snd.init(); askPersist(); continueGame(); };
  $('#bHelp').onclick = () => { $('#help').classList.add('on'); };
  $('#bInstall').onclick = () => openInstall();
  $('#instGo').onclick = async () => { if (!installEvt) return; const e = installEvt; installEvt = null; try { e.prompt(); await e.userChoice; } catch (err) {} closeInstall(); };
  $('#instLater').onclick = () => closeInstall();
  $('#instNever').onclick = () => { localStorage.setItem('saga-install-nein', '1'); closeInstall(); };
  if (isStandalone()) $('#bInstall').style.display = 'none';
  $('#bHelp2').onclick = () => { $('#help').classList.add('on'); };
  $('#bHelpOk').onclick = () => { $('#help').classList.remove('on'); };
  $('#bBack').onclick = () => { $('#create').classList.remove('on'); leaveCreate(); showTitle(); };
  $('#bStart').onclick = () => { G.snd.init(); askPersist(); playIntro(newGame); };
  $('#bIntro').onclick = () => { G.snd.init(); playIntro(showTitle); };
  $('#bResume').onclick = () => resume();
  $('#bTitle').onclick = () => { save(); $('#pause').classList.remove('on'); clearWorld(); setupChapter(1, 0); G.q = null; showTitle(); };
  $('#bRevive').onclick = () => revive();
  $('#bFree').onclick = () => freeRoam();
  $('#sens').oninput = (e) => { sens = +e.target.value; };
  $('#tInv').onclick = (e) => { invY = !invY; e.target.textContent = invY ? 'An' : 'Aus'; e.target.classList.toggle('on', invY); };
  $('#tMus').onclick = () => toggleMusic();
  $('#tSnd').onclick = (e) => { G.snd.setMuted(!G.snd.muted); e.target.textContent = G.snd.muted ? 'Aus' : 'An'; e.target.classList.toggle('on', !G.snd.muted); };
  // Grafik: Automatisch → Hoch → Niedrig → Automatisch
  $('#tGfx').onclick = () => {
    gfxMode = gfxMode === 'auto' ? 'hoch' : gfxMode === 'hoch' ? 'niedrig' : 'auto';
    localStorage.setItem(GFX_KEY, gfxMode);
    aq.fail = [false, false, false];
    aq.set(gfxMode === 'hoch' ? 2 : gfxMode === 'niedrig' ? 0 : matchMedia('(pointer: coarse)').matches ? 1 : 2);
  };
  // Namensvorschläge
  $('#sugg').innerHTML = SUGG.map((s) => `<button class="chip">${s}</button>`).join('');
  $('#sugg').querySelectorAll('.chip').forEach((b) => (b.onclick = () => { $('#nameIn').value = b.textContent; G.snd.ui(); }));
  // Aussehen: jede Wahl baut die Figur rechts sofort neu
  $('#styleCh').innerHTML = STYLES.map(([k, n]) => `<button class="chip" data-st="${k}">${n}</button>`).join('');
  $('#hairSw').innerHTML = HAIRS.map(([n, c]) => `<button data-h="${n}" style="background:${c}" aria-label="Haar ${n}"></button>`).join('');
  $('#eyeSw').innerHTML = EYES.map(([n, c]) => `<button data-e="${c}" style="background:radial-gradient(circle,#15110e 22%,${c} 26%,${c} 62%,#f4efe6 66%)" aria-label="Augen ${n}"></button>`).join('');
  $('#skinSw').innerHTML = SKINS.map((c) => `<button data-s="${c}" style="background:${c}" aria-label="Hautton"></button>`).join('');
  const pick = (k, v) => { G.look[k] = v; crSel(); crBuild(); G.snd.ui(); };
  $('#styleCh').onclick = (e) => { const v = e.target.dataset.st; if (v) pick('style', v); };
  $('#hairSw').onclick = (e) => { const v = e.target.dataset.h; if (v) pick('hair', v); };
  $('#eyeSw').onclick = (e) => { const v = e.target.dataset.e; if (v) pick('eyes', v); };
  $('#skinSw').onclick = (e) => { const v = e.target.dataset.s; if (v) pick('skin', v); };
  $('#frkT').onclick = () => pick('freckles', !G.look.freckles);
  // Schwierigkeit im Figurenbauer und im Pause-Menü
  document.querySelectorAll('#diffCh .chip').forEach((c) => (c.onclick = () => { setDiff(c.dataset.d); G.snd.ui(); }));
  $('#tDiff').onclick = () => { setDiff(G.diff === 'leicht' ? 'normal' : G.diff === 'normal' ? 'schwer' : 'leicht'); save(); G.snd.ui(); };
  setDiff(G.diff);
  $('#ageSeg').onclick = (e) => { const a = +e.target.dataset.a; if (!a) return; crAge = a; crSel(); crBuild(); G.snd.ui(); };
  // Ziehen dreht die Figur
  const cr = $('#create');
  cr.addEventListener('pointerdown', (e) => { if (e.target.closest('.box') || e.target.closest('#ageSeg')) return; crDrag = { x: e.clientX, id: e.pointerId }; });
  addEventListener('pointermove', (e) => { if (!crDrag || e.pointerId !== crDrag.id) return; crYaw += (e.clientX - crDrag.x) * 0.012; crDrag.x = e.clientX; crIdle = 0; });
  addEventListener('pointerup', () => { crDrag = null; });
  addEventListener('pointercancel', () => { crDrag = null; });
  crSel();
}
// ---------------- Vorspann ----------------
// Neue Saga: erst Amy als Erwachsene gegen den Drachen, dann beginnt das Spiel mit ihr als Kind
let intro = null;
function playIntro(after) {
  ['#title', '#create', '#hud'].forEach((s) => $(s).classList.remove('on'));
  leaveCreate();
  state = 'intro';
  intro = new Intro({ G, scene, camera, renderer, sun, hemi, world, onEnd: () => { const it = intro; intro = null; it.dispose(); applyEnv(1); after(); } });
}
// ---------------- Figurenbauer ----------------
let crAge = 1, crYaw = 0.35, crIdle = 0, crDrag = null, crHidden = [];
function crSel() {
  const L = G.look;
  $('#styleCh').querySelectorAll('.chip').forEach((b) => b.classList.toggle('sel', b.dataset.st === (L.style || 'braids')));
  $('#hairSw').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.h === L.hair));
  $('#eyeSw').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.e === L.eyes));
  $('#skinSw').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', b.dataset.s === L.skin));
  const f = $('#frkT'); f.classList.toggle('on', !!L.freckles); f.textContent = L.freckles ? 'Sommersprossen ✓' : 'Sommersprossen';
  $('#ageSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('sel', +b.dataset.a === crAge));
}
// Vorschau in drei Altersstufen; als Erwachsene ohne Kriegsbemalung, damit man das Gesicht sieht
function crBuild() {
  G.player.setChapter(crAge, G.look, 0.5, crAge === 5 ? { warpaint: false } : undefined);
  G.player.place(PL.spawn[0], PL.spawn[1], crYaw);
}
function enterCreate() {
  crAge = 1; crYaw = 0.35; crIdle = 0;
  // Leute und Tiere ausblenden, damit nichts vor der Figur steht
  crHidden = [];
  for (const id in G.npcs) { const r = G.npcs[id].model.root; if (r.visible) { r.visible = false; crHidden.push(r); } }
  for (const e of G.enemies) { const r = e.model.root; if (r.visible) { r.visible = false; crHidden.push(r); } }
  crSel(); crBuild();
}
function leaveCreate() {
  for (const r of crHidden) r.visible = true;
  crHidden = [];
  if (camera.view && camera.view.enabled) camera.clearViewOffset();
}
// Kamera: Figur mittig in den freien Teil des Bildschirms (rechts neben dem Feld, am Handy hochkant darüber)
let crRect = '';
function createCamera(dt) {
  const P = G.player, W = innerWidth, H = innerHeight, b = $('#create .box').getBoundingClientRect();
  const portrait = W <= H;
  const r = portrait ? [0, 0, W, Math.max(120, b.top)] : [Math.min(W - 120, b.right + 8), 0, W, H];
  const key = r.join(',');
  if (key !== crRect) { crRect = key; Object.assign($('#crView').style, { left: r[0] + 'px', top: r[1] + 'px', width: r[2] - r[0] + 'px', height: r[3] - r[1] + 'px' }); }
  const fy0 = r[1] + (r[3] - r[1]) * 0.04, fy1 = r[3] - 74, hp = Math.max(60, fy1 - fy0);
  const cx = (r[0] + r[2]) / 2, cy = (fy0 + fy1) / 2;
  if (!crDrag) { crIdle += dt; if (crIdle > 4) crYaw += dt * 0.25; }
  P.yaw += angDiff(P.yaw, crYaw) * Math.min(1, dt * 12);
  const h = P.h, tan = Math.tan((camera.fov * Math.PI) / 360);
  const d = clamp((h * 1.12 * H) / (2 * tan * hp), 1.2, 30);
  const ty = P.pos.y + h * 0.5, a = 0.35;
  camera.position.set(P.pos.x + Math.sin(a) * d, ty + d * 0.06, P.pos.z + Math.cos(a) * d);
  camera.lookAt(P.pos.x, ty, P.pos.z);
  camera.setViewOffset(W, H, W / 2 - cx, H / 2 - cy, W, H);
}
// ---------------- Als App installieren ----------------
function isStandalone() { return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || navigator.standalone === true; }
function installHow() {
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const ipad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const inApp = /Instagram|FBAN|FBAV|WhatsApp|Snapchat|TikTok|Line\//.test(ua);
  const share = '<span class="sym">⬆︎ Teilen</span>';
  if (inApp) return `<p>Du hast den Link in einer anderen App geöffnet. Tippe oben auf <span class="sym">⋯</span> und wähle <b>„In ${ios ? 'Safari' : 'Chrome'} öffnen“</b>. Dann siehst du hier, wie es weitergeht.</p>`;
  if (ios && /CriOS|FxiOS|EdgiOS/.test(ua)) return `<ol><li>Tippe auf ${share} (oben rechts neben der Adresse).</li><li>Wähle <b>„Zum Home-Bildschirm“</b>.</li><li>Tippe auf <b>„Hinzufügen“</b>.</li></ol>`;
  if (ios) return `<ol><li>Tippe unten ${ipad ? 'oder oben rechts ' : ''}auf ${share}. Siehst du es nicht, tippe zuerst auf <span class="sym">⋯</span>.</li><li>Scrolle etwas und wähle <b>„Zum Home-Bildschirm“</b>.</li><li>Tippe oben rechts auf <b>„Hinzufügen“</b>.</li></ol><p class="klein">Starte die Saga danach immer über das Symbol auf dem Home-Bildschirm, nicht über Safari. Nur dann bleibt dein Spielstand sicher.</p>${sync.code && loadSave() ? `<p class="klein">Die App hat ihren eigenen Speicher. Falls deine Saga dort fehlt: in der App auf „Auf allen Geräten spielen“ tippen und diesen Code eingeben: <b>${zeigeCode(sync.code)}</b></p>` : ''}`;
  if (/SamsungBrowser/.test(ua)) return `<ol><li>Tippe unten auf <span class="sym">≡</span>.</li><li>Wähle <b>„Seite hinzufügen zu“</b> → <b>„Startbildschirm“</b>.</li></ol>`;
  if (/Android/.test(ua)) return installEvt ? '<p>Tippe auf „Jetzt installieren“.</p>' : `<ol><li>Tippe oben rechts auf <span class="sym">⋮</span>.</li><li>Wähle <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b>.</li></ol>`;
  if (/Macintosh/.test(ua) && /Safari/.test(ua) && !/Chrome|Edg/.test(ua)) return `<ol><li>Oben im Menü <b>Ablage</b> öffnen.</li><li><b>„Zum Dock hinzufügen“</b> wählen.</li></ol>`;
  return installEvt ? '<p>Klicke auf „Jetzt installieren“.</p>' : `<ol><li>Rechts in der Adressleiste auf das Symbol <span class="sym">⊕</span> (Installieren) klicken.</li><li>Oder im Browsermenü <span class="sym">⋮</span> <b>„Saga der Schildmaid installieren“</b> wählen.</li></ol>`;
}
function openInstall() {
  $('#instHow').innerHTML = installHow();
  $('#instGo').style.display = installEvt ? 'block' : 'none';
  $('#inst').classList.add('on');
}
function closeInstall() { $('#inst').classList.remove('on'); }
// Beim ersten Öffnen auf Handy und Tablet von selbst zeigen, solange die Saga nicht installiert ist
function maybeInstall() {
  const mobile = matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 1;
  if (mobile && !isStandalone() && !localStorage.getItem('saga-install-nein') && !/[?&]noinst/.test(location.search)) openInstall();
}
function toggleMusic() { G.snd.setMusic(!G.snd.musicOn); const b = $('#tMus'); b.textContent = G.snd.musicOn ? 'An' : 'Aus'; b.classList.toggle('on', G.snd.musicOn); }
function openCreate() {
  $('#title').classList.remove('on'); $('#create').classList.add('on'); state = 'create';
  enterCreate();
  // Am Handy nicht sofort die Tastatur aufklappen, sonst ist die Figur verdeckt
  if (!matchMedia('(pointer: coarse)').matches) setTimeout(() => $('#nameIn').focus(), 50);
}
function beginPlay() {
  state = 'play';
  if (touch && touch.on) { try { const r = document.documentElement.requestFullscreen && document.documentElement.requestFullscreen({ navigationUI: 'hide' }); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
  $('#hud').classList.add('on');
  $('#hName').textContent = G.name;
  grabMouse();
}
function newGame() {
  G.name = ($('#nameIn').value || '').trim() || SUGG[0];
  $('#create').classList.remove('on'); leaveCreate();
  Object.assign(G, { ruhm: 0, chRuhm: 0, qi: 0, runes: [], done: false, stats: { kills: 0, time: 0, deaths: 0 }, time: 0, gen: Date.now() });
  G.q = null; dlg.queue = []; dlg.cur = null;
  setupChapter(1, 0);
  G.player.place(PL.spawn[0], PL.spawn[1] + 1, Math.PI); camYaw = Math.PI; camPitch = 0.22;
  save();
  beginPlay();
  showCard(1, '', null, () => startQuest(0));
}
function continueGame() {
  const s = loadSave(); if (!s) return;
  Object.assign(G, { name: s.name, look: s.look || { hair: 'blond', skin: '#eac0a0' }, ruhm: s.ruhm, chRuhm: s.chRuhm, qi: s.qi, runes: s.runes || [], stats: s.stats || { kills: 0, time: 0, deaths: 0 }, done: !!s.done, gen: s.gen || 0 });
  setDiff(s.diff || 'normal');
  dlg.queue = []; dlg.cur = null;
  $('#title').classList.remove('on');
  const prog = s.chRuhm / CHAPTERS[s.ch].goal;
  setupChapter(s.ch, Math.min(1, prog));
  if (s.done) { G.player.forceSize(2.0, 1.56); G.player.place(0, -15, Math.PI); beginPlay(); freeRoam(); return; }
  placeAtCheckpoint();
  beginPlay();
  G.toast(`Kapitel ${s.ch}: ${CHAPTERS[s.ch].title}`, 'big');
  G.after(0.6, () => startQuest(s.qi));
}
function openPause() {
  if (state !== 'play') return;
  state = 'pause'; save();
  // Maus freigeben, sonst landen Klicks im Menü beim Spielbild
  try { if (document.pointerLockElement) document.exitPointerLock(); } catch (e) {}
  $('#pMeta').textContent = `${G.name} · Kapitel ${G.chapter} · ${fmtM(G.player.h)} · Verborgene Runen ${G.runes.length}/${HIDDEN_RUNES.length}`;
  $('#pause').classList.add('on');
}
function resume() { $('#pause').classList.remove('on'); $('#help').classList.remove('on'); state = 'play'; grabMouse(); }

// ---------------- Kamera ----------------
const camPos = new THREE.Vector3(), camLook = new THREE.Vector3(), tmp = new THREE.Vector3();
function updateCamera(dt) {
  const P = G.player;
  if (keys.has('ArrowLeft')) camYaw += dt * 2.2;
  if (keys.has('ArrowRight')) camYaw -= dt * 2.2;
  if (keys.has('ArrowUp')) camPitch = clamp(camPitch - dt * 1.2, -0.45, 1.15);
  if (keys.has('ArrowDown')) camPitch = clamp(camPitch + dt * 1.2, -0.45, 1.15);
  // Anvisieren: Kamera dreht sich zum Ziel, Blick wandert etwas zu ihm hin
  const L = G.lock && G.lock.alive ? G.lock : null;
  lockK = lerp(lockK, L ? 1 : 0, Math.min(1, dt * 4));
  if (L) camYaw += angDiff(camYaw, Math.atan2(L.pos.x - P.pos.x, L.pos.z - P.pos.z)) * Math.min(1, dt * 5);
  // ohne Maus-Sperre: Kamera schwenkt beim Laufen langsam hinter die Heldin
  else if (!locked && G.time - lastMouse > 1.5 && P.speedNow > 1 && !G.lockInput) camYaw += angDiff(camYaw, P.yaw) * Math.min(1, dt * 0.8);
  let d = (2.3 + P.h * 1.75) * zoom;
  if (G.bossE && G.bossE.alive && G.bossE.cfg.giant) d += 5;
  const tgt = tmp.set(P.pos.x, P.pos.y + P.h * 0.92, P.pos.z);
  const rx = -Math.cos(camYaw), rz = Math.sin(camYaw);
  tgt.x += rx * P.h * 0.22; tgt.z += rz * P.h * 0.22;
  const cp = Math.cos(camPitch), sp = Math.sin(camPitch);
  let x = tgt.x - Math.sin(camYaw) * cp * d, y = tgt.y + sp * d, z = tgt.z - Math.cos(camYaw) * cp * d;
  const gh = heightAt(x, z) + 0.45; if (y < gh) y = gh;
  const k = Math.min(1, dt * 14);
  camPos.set(lerp(camPos.x, x, k), lerp(camPos.y, y, k), lerp(camPos.z, z, k));
  camLook.copy(tgt);
  if (lockK > 0.01 && (L || lastLockAim)) { if (L) lastLockAim = L.aimPoint().clone(); camLook.lerp(lastLockAim, 0.22 * lockK); }
  camera.position.copy(camPos);
  // Wackeln: weiche Schwingung statt Zittern, mit leichtem Kippen
  shakeT += dt;
  const sh = Math.min(1.2, fx.shake);
  if (sh > 0.001) {
    const t = shakeT, a = sh * sh * 0.9 + sh * 0.15;
    const ox = (Math.sin(t * 43) + Math.sin(t * 27.3 + 1.7) * 0.6) * a * 0.32, oy = (Math.sin(t * 37.1 + 0.4) + Math.sin(t * 23.9 + 2.2) * 0.6) * a * 0.28;
    camera.position.x += Math.cos(camYaw) * ox; camera.position.z -= Math.sin(camYaw) * ox; camera.position.y += oy;
  }
  camera.lookAt(camLook);
  if (sh > 0.001) camera.rotateZ(Math.sin(shakeT * 31.7) * sh * sh * 0.05);
  // Sichtfeld: kurzer Ruck bei schweren Treffern, enger in der Zeitlupe
  const fov = 60 - fx.kick * 5 - (G.slowT > 0 ? 9 * Math.min(1, G.slowT * 2) : 0);
  if (Math.abs(camera.fov - fov) > 0.05) { camera.fov = lerp(camera.fov, fov, Math.min(1, dt * 18)); camera.updateProjectionMatrix(); }
}
let shakeT = 0, lockK = 0, lastLockAim = null;
// ---------------- Anvisieren ----------------
// T, Tab oder der Ziel-Knopf: nächster Gegner vor der Kamera; noch einmal = lösen.
// Fällt das Ziel, springt die Sperre zum nächsten nahen Gegner.
function lockCandidate(exclude) {
  const P = G.player; let best = null, bs = 1e9;
  for (const e of G.enemies) {
    if (!e.alive || e.passive || e.noHit || e.noTarget || e === exclude || e.cfg.static) continue;
    const dx = e.pos.x - P.pos.x, dz = e.pos.z - P.pos.z, d = Math.hypot(dx, dz);
    if (d > 26 || (!e.alert && d > 14)) continue;
    const sc = d + Math.abs(angDiff(camYaw, Math.atan2(dx, dz))) * 6;
    if (sc < bs) { bs = sc; best = e; }
  }
  return best;
}
function toggleLock() {
  if (G.lock) { G.lock = null; G.snd.ui(); return; }
  G.lock = lockCandidate(); G.lockUsed = true;
  if (G.lock) G.snd.ui(); else G.toast('Kein Gegner in der Nähe');
}
let lockMark = null, lockOn = null;
function updateTargetLock(dt) {
  const L = G.lock, P = G.player;
  if (L) {
    if (P.dead) G.lock = null;
    else if (!L.alive || L.remove) G.lock = lockCandidate(L);
    else if (Math.hypot(L.pos.x - P.pos.x, L.pos.z - P.pos.z) > 32) G.lock = null;
  }
  if (!lockMark) {
    lockMark = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.42, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color('#ffc93a').multiplyScalar(2.4), depthTest: false, transparent: true, fog: false }));
    lockMark.rotation.x = Math.PI; lockMark.renderOrder = 20; scene.add(lockMark);
  }
  const T = G.lock;
  lockMark.visible = !!T;
  if (T) {
    const top = T.pos.y + T.h * (T.cfg.quad ? 0.85 : T.cfg.giant ? 1.0 : 1.05) + 0.45 + Math.sin(G.time * 4) * 0.08;
    lockMark.position.set(T.pos.x, top, T.pos.z); lockMark.rotation.y += dt * 2.5;
    lockMark.scale.setScalar(clamp(camera.position.distanceTo(lockMark.position) / 9, 1, 3.2));
  }
  if (!!T !== lockOn) { lockOn = !!T; const b = $('#tLock'); if (b) b.classList.toggle('on', lockOn); }
}
function titleCamera(dt, t) {
  if (state === 'create') createCamera(dt);
  else {
    if (camera.view && camera.view.enabled) camera.clearViewOffset();
    const a = t * 0.04;
    camera.position.set(Math.sin(a) * 62, 26, Math.cos(a) * 62);
    camera.lookAt(0, 7, -4);
  }
  G.player.model.update(dt, { speed: 0 });
  G.player.syncModel();
}

// ---------------- HUD ----------------
const hud = { compassBuilt: false };
function buildCompass() {
  const marks = [['N', 0], ['NO', 45], ['O', 90], ['SO', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
  let h = marks.map(([n, b]) => `<span data-b="${b}">${n}</span>`).join('');
  for (let b = 15; b < 360; b += 15) if (b % 45) h += `<span class="tick" data-b="${b}"></span>`;
  h += '<span class="mk" id="cMk">◆</span>';
  $('#compass').innerHTML = h; hud.compassBuilt = true;
  hud.marks = [...$('#compass').querySelectorAll('span[data-b]')].map((el) => ({ el, b: (+el.dataset.b * Math.PI) / 180 }));
}
function markerPos() {
  const m = G.marker; if (!m) return null;
  if (m.type === 'pos') return [m.x, m.z];
  if (m.type === 'npc') { const n = G.npcs[m.id]; return n ? [n.pos.x, n.pos.z] : null; }
  if (m.type === 'tag') {
    let best = null, bd = 1e9; const P = G.player.pos;
    for (const e of G.enemies) if (e.tag === m.tag && e.alive && !e.caught) { const d = Math.hypot(e.pos.x - P.x, e.pos.z - P.z); if (d < bd) { bd = d; best = e; } }
    return best ? [best.pos.x, best.pos.z] : null;
  }
  return null;
}
// Schwebende Rauten über allen Zielen einer Aufgabe (z. B. jedes Huhn). Sie
// werden immer obenauf gezeichnet, auch wenn Amy oder ein Haus davor steht.
const tagMarks = new Map();
let tagGeo = null, tagMat = null;
function updateTagMarks() {
  const m = G.marker, live = new Set();
  if (m && m.type === 'tag' && !G.cardOn) {
    for (const e of G.enemies) {
      if (e.tag !== m.tag || !e.alive || e.caught) continue;
      live.add(e);
      let mk = tagMarks.get(e);
      if (!mk) {
        tagGeo ||= new THREE.OctahedronGeometry(0.16, 0);
        tagMat ||= new THREE.MeshBasicMaterial({ color: '#ffd34d', depthTest: false, transparent: true, opacity: 0.95, fog: false });
        mk = new THREE.Mesh(tagGeo, tagMat); mk.scale.set(1, 1.6, 1); mk.renderOrder = 10; scene.add(mk); tagMarks.set(e, mk);
      }
      mk.position.set(e.pos.x, e.pos.y + e.h + 0.55 + Math.sin(G.time * 4 + e.id) * 0.08, e.pos.z);
      mk.rotation.y = G.time * 2.5;
    }
  }
  for (const [e, mk] of tagMarks) if (!live.has(e)) { scene.remove(mk); tagMarks.delete(e); }
}
const mv3 = new THREE.Vector3();
function updateHUD(dt) {
  updateTagMarks();
  const P = G.player;
  if (!hud.compassBuilt) buildCompass();
  $('#hSub').textContent = `Alter ${HERO_STAGE[G.chapter].age} · ${fmtM(P.h)}`;
  $('#hpB i').style.width = (100 * P.hp / P.maxHp) + '%';
  $('#stB i').style.width = Math.max(0, P.stamina) + '%';
  $('#raB i').style.width = P.berserk > 0 ? (100 * P.berserk / 12) + '%' : P.rage + '%';
  $('#raB').classList.toggle('full', P.rage >= 100 && P.canRage);
  $('#rageV').style.opacity = P.berserk > 0 ? '1' : '0';
  $('#ruhmN').textContent = G.ruhm;
  if (touch && touch.on) {
    $('#tAxe').style.display = P.canThrow ? 'flex' : 'none';
    $('#tRage').style.display = P.canRage ? 'flex' : 'none';
    $('#tRage').classList.toggle('full', P.rage >= 100 || P.berserk > 0);
  }
  if (G.bossE) $('#bossB').style.width = Math.max(0, 100 * G.bossE.hp / G.bossE.maxHp) + '%';
  const cb = Math.atan2(Math.sin(camYaw), -Math.cos(camYaw));
  for (const m of hud.marks) { const d = angDiff(cb, m.b); m.el.style.display = Math.abs(d) > 1.5 ? 'none' : 'block'; m.el.style.left = 50 + (d / Math.PI) * 100 + '%'; }
  const mp = markerPos(), mk = $('#cMk'), mark = $('#mark');
  if (mp && !G.cardOn) {
    const b = Math.atan2(mp[0] - P.pos.x, -(mp[1] - P.pos.z)), d = angDiff(cb, b);
    mk.style.display = 'block'; mk.style.left = 50 + clamp(d / Math.PI, -0.48, 0.48) * 100 + '%';
    const dist = Math.hypot(mp[0] - P.pos.x, mp[1] - P.pos.z);
    $('#mdist').textContent = Math.round(dist) + ' m';
    mv3.set(mp[0], heightAt(mp[0], mp[1]) + 2.6, mp[1]).project(camera);
    if (mv3.z < 1 && Math.abs(mv3.x) < 1.1 && Math.abs(mv3.y) < 1.1 && dist > 3) {
      mark.style.display = 'block';
      mark.style.transform = `translate(${(mv3.x * 0.5 + 0.5) * innerWidth}px,${(-mv3.y * 0.5 + 0.5) * innerHeight}px) translate(-50%,-100%)`;
      $('#markD').textContent = Math.round(dist) + ' m';
    } else mark.style.display = 'none';
  } else { mk.style.display = 'none'; $('#mdist').textContent = ''; mark.style.display = 'none'; }
  if (hintT > 0) { if (!dlg.cur) hintT -= dt; $('#hint').style.display = hintT > 0 && !dlg.cur ? 'block' : 'none'; }
}

// ---------------- Interaktion ----------------
function findInteract() {
  const P = G.player.pos; let best = null, bd = 1e9;
  for (const i of G.interacts) { const d = Math.hypot(i.x - P.x, i.z - P.z); if (d < i.r && d < bd) { bd = d; best = i; } }
  for (const id in G.npcs) {
    const n = G.npcs[id], d = Math.hypot(n.pos.x - P.x, n.pos.z - P.z);
    if (d < 2.4 + G.player.radius && d < bd) { bd = d; best = { npc: n, label: 'Reden mit ' + n.name }; }
  }
  return best;
}
function useInteract(i) {
  if (i.npc) {
    const id = i.npc.id, q = G.q;
    if (q && !q.done && q.def.talk && q.def.talk(G, q, id)) return;
    const ch = i.npc.chatter; if (!ch.length) return;
    let line = ch[i.npc.ci++ % ch.length]; if (typeof line === 'function') line = line();
    G.say([[id, line]]);
  } else i.use();
}

// ---------------- Hauptschleife ----------------
let last = performance.now(), saveT = 0, cullT = 0, manual = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (neueDa && state === 'title' && !document.querySelector('.ov.on:not(#title)')) neuLaden();
  const raw = (now - last) / 1000, dt = Math.min(0.05, raw); last = now;
  if (!manual) {
    tick(dt, now / 1000, true);
    if (gfxMode === 'auto' && !document.hidden && (state === 'play' || state === 'intro')) aq.frame(raw);
  }
}
let bodyPlay = null, bodyLock = null;
function tick(dt, t, render) {
  const pl = state === 'play', lk = !!G.lockInput;
  if (pl !== bodyPlay) { bodyPlay = pl; document.body.classList.toggle('playing', pl); if (!pl && touch) touch.release(); }
  if (lk !== bodyLock) { bodyLock = lk; document.body.classList.toggle('locked', lk); if (lk && touch) touch.release(); }
  if (state === 'play') updateGame(dt);
  else if (state === 'intro' && intro) intro.update(dt);
  else if (state === 'title' || state === 'create') titleCamera(dt, t);
  // NPCs auch im Titelbild bewegen
  if (state === 'title' || state === 'create') for (const id in G.npcs) G.npcs[id].update(dt);
  // im Vorspann läuft die Welt mit (Zeitlupe, Standbild)
  const wdt = state === 'intro' && intro ? intro.wdt : dt;
  world.update(wdt, camera.position, G.sunDir, sun.color, G.player.pos);
  fx.update(wdt, camera.position);
  // Sonne folgt
  const P = G.player.pos;
  sun.position.set(P.x + G.sunDir.x * 90, P.y + G.sunDir.y * 90, P.z + G.sunDir.z * 90);
  sun.target.position.set(P.x, P.y, P.z); sun.target.updateMatrixWorld();
  if (render) post.render();
  pressed.clear();
}
function updateGame(dt) {
  G.time += dt; G.stats.time += dt;
  let gdt = dt;
  if (G.hitStop > 0) { G.hitStop -= dt; gdt = dt * 0.06; }
  else if (G.slowT > 0) { G.slowT -= dt; gdt = dt * lerp(G.slowK, 1, clamp(1 - G.slowT / 0.4, 0, 1)); }
  fx.ts = gdt / Math.max(1e-6, dt);
  for (let i = G.timers.length - 1; i >= 0; i--) { const tm = G.timers[i]; tm.t -= dt; if (tm.t <= 0) { G.timers.splice(i, 1); tm.fn(); } }
  // Dialog / Minispiel
  if (dlg.cur) {
    if (dlg.shown < dlg.full.length) { dlg.shown = Math.min(dlg.full.length, dlg.shown + dt * 70); $('#dTxt').textContent = dlg.full.slice(0, Math.floor(dlg.shown)); }
    if (hit('KeyE', 'Space', 'Enter', 'M0')) { advanceDialog(); pressed.clear(); }
  } else if (miniOn) {
    miniOn.t += dt;
    const p = Math.abs(((miniOn.t * miniOn.speed) % 2) - 1);
    $('#mNeedle').style.left = p * 100 + '%';
    if (hit('KeyE', 'Space', 'M0')) { stopMini(); pressed.clear(); }
  }
  updateLock();
  // Eingabe
  let f = (down('KeyW') ? 1 : 0) - (down('KeyS') ? 1 : 0), r = (down('KeyD') ? 1 : 0) - (down('KeyA') ? 1 : 0);
  const st = touch && touch.move();
  if (st) { f = -st.y; r = st.x; }
  let mx = Math.sin(camYaw) * f + -Math.cos(camYaw) * r, mz = Math.cos(camYaw) * f + Math.sin(camYaw) * r;
  const ml = Math.hypot(mx, mz); if (ml > 1) { mx /= ml; mz /= ml; }
  const free = !G.lockInput;
  const inp = {
    move: { x: mx, z: mz }, sprint: down('ShiftLeft', 'ShiftRight') || (!!st && st.mag > 0.92),
    light: free && hit('M0', 'KeyJ'), heavy: free && hit('M2', 'KeyK'), roll: free && hit('Space'),
    block: free && down('KeyQ', 'KeyL', 'M1'), throw: free && hit('KeyF'), rage: free && hit('KeyR'),
    camYaw, camPitch: -camPitch + 0.2,
  };
  // Anvisieren (T, Tab, Ziel-Knopf); Tipp beim ersten Kampf ab Kapitel 2
  if (free && hit('KeyT', 'Tab')) toggleLock();
  updateTargetLock(dt);
  if (!G.lockUsed && !G.lockTip && G.chapter >= 2 && G.enemies.some((e) => e.alive && e.alert && !e.passive && e.pos.distanceTo(G.player.pos) < 15)) {
    G.lockTip = true; G.toast(touch && touch.on ? 'Tipp: Mit dem Ziel-Knopf visierst du einen Gegner an.' : 'Tipp: Mit T oder Tab visierst du einen Gegner an.');
  }
  // Interaktion
  const it = free ? findInteract() : null;
  const pr = $('#prompt');
  if (it) { pr.style.display = 'block'; $('#promptT').textContent = it.label; if (hit('KeyE')) useInteract(it); } else pr.style.display = 'none';
  if (touch && touch.on) { const tu = $('#tUse'); if (it) { if (tu.textContent !== it.label) tu.textContent = it.label; tu.style.display = 'flex'; } else tu.style.display = 'none'; }
  G.player.update(gdt, inp);
  for (const e of G.enemies) e.update(gdt);
  for (let i = G.enemies.length - 1; i >= 0; i--) if (G.enemies[i].remove) { G.enemies[i].dispose(); G.enemies.splice(i, 1); }
  for (const id in G.npcs) G.npcs[id].update(gdt);
  for (const p of G.projectiles) p.update(gdt);
  G.projectiles = G.projectiles.filter((p) => p.alive);
  for (const f2 of G.foods) f2.update(gdt);
  G.foods = G.foods.filter((f2) => f2.alive);
  // Sammelobjekte
  const P = G.player;
  for (const c of G.collect) {
    if (c.got) continue;
    c.c.orb.position.y = 1.3 + Math.sin(G.time * 2 + c.i) * 0.12; c.c.orb.rotation.y += dt * 2;
    if (Math.hypot(P.pos.x - c.x, P.pos.z - c.z) < 1.4 + P.radius) {
      c.got = true; c.c.g.visible = false; G.runes.push(c.i);
      fx.sparkle(new THREE.Vector3(c.x, heightAt(c.x, c.z) + 1, c.z), '#ffd34d', 30); G.snd.pickup();
      G.addRuhm(12, `Verborgener Runenstein (${G.runes.length}/${HIDDEN_RUNES.length})`);
      save();
    }
  }
  if (G.q && !G.q.done && G.q.def.update) G.q.def.update(G, G.q, gdt);
  updateAmbient(dt);
  updateCamera(dt);
  updateHUD(dt);
  // Ressourcen sparen: Figuren weit weg ausblenden
  cullT -= dt;
  if (cullT <= 0) {
    cullT = 0.25; const cx = camera.position.x, cz = camera.position.z;
    for (const e of G.enemies) e.model.root.visible = Math.hypot(e.pos.x - cx, e.pos.z - cz) < (e.isBoss ? 220 : 110);
    for (const id in G.npcs) { const n = G.npcs[id]; n.model.root.visible = Math.hypot(n.pos.x - cx, n.pos.z - cz) < 110; }
  }
  saveT += dt; if (saveT > 25) { saveT = 0; save(); }
  if (G.bossE && !G.bossE.alive) G.boss(null);
}

boot().catch((e) => { console.error(e); $('#loadtxt').textContent = 'Fehler beim Laden: ' + e.message; });

// Testhilfe (nur mit ?debug in der Adresse)
if (location.search.includes('debug')) window.__saga = { info: () => renderer.info.render, save: () => save(), openPause: () => openPause(), run: (n, dt = 1 / 30, keysDown = []) => { manual = true; for (let i = 0; i < n; i++) { for (const k of keysDown) pressed.add(k); tick(dt, performance.now() / 1000, i === n - 1); } }, auto: () => { manual = false; }, G, startQuest, setupChapter, placeAtCheckpoint, completeQuest, nextChapter, ending, showEnd, get state() { return state; }, get intro() { return intro; }, playIntro, get manual() { return manual; }, get lock() { return G.lock; }, toggleLock, setDiff, gfx: () => ({ mode: gfxMode, level: post.level, on: post.on, w: post.main ? post.main.width : 0, samples: post.main ? post.main.samples : 0, dof: !!post.dof, log: aq.log.slice(), grade: post.gradeKey }), setGfx: (l) => aq.set(l), aq: () => aq, set state(v) { state = v; }, keys, pressed, setCam: (y, p) => { camYaw = y; camPitch = p; }, get cam() { return [camYaw, camPitch]; } };
