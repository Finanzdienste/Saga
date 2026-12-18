// Vorspann: Amy als erwachsene Schildmaid gegen einen Drachen. Kamerafahrt,
// Feueratem, Sprung in Zeitlupe, Standbild mit Untertitel – dann beginnt die
// Saga, als sie noch ein Kind war. Alles im Spiel erzeugt, keine Dateien.
import * as THREE from 'three';
import { Dragon } from './models.js';
import { PL, heightAt } from './world.js';
import { clamp, lerp, smooth, angDiff } from './util.js';

// Tobis Untertitel (Rechtschreibung leicht geglättet)
export const INTRO_TEXT = ["Well, you're probably wondering how I ended up in this situation.", 'Well, let me explain …'];
const LATER = 'Viele Jahre früher …';
const MOUNT = [235, -265];

// ---------- Feuer, Rauch und Glut: ein Punktwolken-Netz, ein Zeichenaufruf ----------
// Vormultipliertes Alpha: Feuer leuchtet additiv, Rauch deckt ab.
const VS = `attribute float size; attribute vec4 rgba; attribute float add; uniform float uH; varying vec4 vC; varying float vA;
void main(){ vC = rgba; vA = add; vec4 mv = modelViewMatrix * vec4(position, 1.0);
gl_PointSize = size * projectionMatrix[1][1] * uH * 0.5 / max(0.2, -mv.z); gl_Position = projectionMatrix * mv; }`;
const FS = `uniform sampler2D map; varying vec4 vC; varying float vA;
void main(){ float a = texture2D(map, gl_PointCoord).a * vC.a; if (a < 0.004) discard; gl_FragColor = vec4(vC.rgb * a, a * (1.0 - vA)); }`;
function softTex() {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.35, 'rgba(255,255,255,0.6)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, S, S);
  return new THREE.CanvasTexture(cv);
}
const FIRE = [[0, 1, 0.9, 0.6], [0.12, 1, 0.62, 0.18], [0.45, 0.92, 0.26, 0.05], [0.8, 0.4, 0.06, 0.02], [1, 0.1, 0.02, 0.02]];
class Flames {
  constructor(scene, h, n = 1400) {
    this.n = n; this.i = 0; this.t = 0;
    const f = (k) => new Float32Array(n * k);
    Object.assign(this, { px: f(1), py: f(1), pz: f(1), vx: f(1), vy: f(1), vz: f(1), age: f(1), life: f(1), s0: f(1), s1: f(1), kind: new Uint8Array(n), seed: f(1) });
    this.pos = f(3); this.rgba = f(4); this.size = f(1); this.add = f(1);
    const g = this.geo = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('rgba', new THREE.BufferAttribute(this.rgba, 4).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('size', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('add', new THREE.BufferAttribute(this.add, 1).setUsage(THREE.DynamicDrawUsage));
    this.tex = softTex();
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: this.tex }, uH: { value: h } }, vertexShader: VS, fragmentShader: FS,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.pts = new THREE.Points(g, this.mat); this.pts.frustumCulled = false; this.pts.renderOrder = 4;
    scene.add(this.pts);
  }
  // kind: 0 Feuerstoß, 1 Rauch, 2 Glut, 3 Bodenflamme
  emit(kind, x, y, z, vx, vy, vz, life, s0, s1) {
    const i = this.i = (this.i + 1) % this.n;
    this.px[i] = x; this.py[i] = y; this.pz[i] = z; this.vx[i] = vx; this.vy[i] = vy; this.vz[i] = vz;
    this.age[i] = 0; this.life[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.kind[i] = kind; this.seed[i] = Math.random() * 100;
  }
  // shield: { x, y, z, r, nx, nz, ux, uz } – der Schild lenkt den Feuerstoß zur Seite ab
  update(dt, ground, shield, onHit) {
    this.t += dt;
    const { px, py, pz, vx, vy, vz, age, life, kind } = this;
    for (let i = 0; i < this.n; i++) {
      if (age[i] >= life[i]) { this.size[i] = 0; continue; }
      age[i] += dt;
      const k = kind[i], u = Math.min(1, age[i] / life[i]);
      if (k === 0) {
        const dr = Math.exp(-dt * 1.2); vx[i] *= dr; vz[i] *= dr; vy[i] = vy[i] * dr + dt * 2.5;
        if (shield) {
          const dx = px[i] - shield.x, dy = py[i] - shield.y, dz = pz[i] - shield.z;
          const vn = vx[i] * shield.nx + vz[i] * shield.nz;
          if (vn < 0 && dx * dx + dy * dy + dz * dz < shield.r * shield.r) {
            // Anteil auf die Heldin zu wegnehmen, seitlich und nach hinten weiterschieben
            const side = (Math.random() - 0.5) * 2, sp = -vn;
            vx[i] += -vn * shield.nx - shield.nx * sp * 0.25 + shield.ux * side * sp * 0.75;
            vz[i] += -vn * shield.nz - shield.nz * sp * 0.25 + shield.uz * side * sp * 0.75;
            vy[i] += (Math.random() - 0.3) * sp * 0.45;
            if (onHit && Math.random() < 0.04) onHit();
          }
        }
        if (py[i] < ground + 0.25) { py[i] = ground + 0.25; vy[i] = Math.abs(vy[i]) * 0.25; }
      } else if (k === 1) { vy[i] += dt * 0.8; const dr = Math.exp(-dt * 0.6); vx[i] *= dr; vz[i] *= dr; }
      else if (k === 2) { vx[i] += Math.sin(this.t * 2 + this.seed[i]) * dt * 0.8; vz[i] += Math.cos(this.t * 1.7 + this.seed[i]) * dt * 0.8; }
      else { vy[i] += dt * 1.5; }
      px[i] += vx[i] * dt; py[i] += vy[i] * dt; pz[i] += vz[i] * dt;
      this.pos[i * 3] = px[i]; this.pos[i * 3 + 1] = py[i]; this.pos[i * 3 + 2] = pz[i];
      this.size[i] = lerp(this.s0[i], this.s1[i], Math.pow(u, 0.6));
      let r, g, b, a, ad = 1;
      if (k === 0 || k === 3) {
        let j = 0; while (j < FIRE.length - 2 && u > FIRE[j + 1][0]) j++;
        const A = FIRE[j], B = FIRE[j + 1], w = (u - A[0]) / (B[0] - A[0]);
        r = lerp(A[1], B[1], w); g = lerp(A[2], B[2], w); b = lerp(A[3], B[3], w);
        a = Math.min(1, age[i] / 0.05) * Math.pow(1 - u, 1.2) * (k === 0 ? 0.3 : 0.42);
      } else if (k === 1) { r = 0.08; g = 0.06; b = 0.06; a = Math.sin(Math.PI * u) * 0.5; ad = 0; }
      else { r = 1; g = 0.62; b = 0.22; a = (1 - u) * (0.65 + 0.35 * Math.sin(this.t * 18 + this.seed[i])); }
      const o = i * 4, C = this.rgba; C[o] = r; C[o + 1] = g; C[o + 2] = b; C[o + 3] = a; this.add[i] = ad;
    }
    const at = this.geo.attributes;
    at.position.needsUpdate = at.rgba.needsUpdate = at.size.needsUpdate = at.add.needsUpdate = true;
  }
  dispose(scene) { scene.remove(this.pts); this.geo.dispose(); this.mat.dispose(); this.tex.dispose(); }
}

// ---------- der Vorspann ----------
const $ = (s) => document.querySelector(s);
const V = () => new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
// Flugbahn des Drachen: [Zeit, vor (zum Berg), rechts, hoch] relativ zur Arena
const PATH = [[0, 46, 34, 24], [1.5, 32, -4, 19], [2.8, 12, -24, 15], [3.8, -13, -8, 14], [4.7, -3, 15, 11], [5.45, 6.5, 2, 6.5], [5.9, 6.5, 2, 0]];
const LAND = 5.9;

export class Intro {
  // c: { G, scene, camera, renderer, sun, hemi, world, onEnd }
  constructor(c) {
    Object.assign(this, c);
    const G = this.G;
    this.st = 0; this.rt = 0; this.scale = 1; this.wdt = 0; this.phase = 'film'; this.ft = 0; this.fired = new Set(); this.shake = 0;
    const [ax, az] = PL.arena;
    this.A = new THREE.Vector3(ax, heightAt(ax, az), az);
    this.D = new THREE.Vector3(MOUNT[0] - ax, 0, MOUNT[1] - az).normalize();
    this.R = new THREE.Vector3(-this.D.z, 0, this.D.x);
    // Abendrot über der Arena am Berg
    this.mood();
    // Amy, viele Jahre später
    G.player.setChapter(5, G.look, 1, { cloak: null });
    this.amyYaw = Math.atan2(this.D.x, this.D.z);
    const s0 = this.at(-8, -0.6, 0);
    G.player.place(s0.x, s0.z, this.amyYaw);
    G.player.model.update(0, { speed: 0 }); G.player.syncModel();
    this.amyD = -8; this.amyR = -0.6; this.speed = 0; this.leap = null;
    // der Drache
    this.dragon = new Dragon();
    this.dragon.root.rotation.order = 'YXZ'; this.dragon.root.scale.setScalar(1.3);
    this.scene.add(this.dragon.root);
    this.curve = new THREE.CatmullRomCurve3(PATH.map(([, d, r, u]) => this.at(d, r, u)), false, 'centripetal');
    this.placeDragon(0, 0);
    // Feuer
    this.fl = new Flames(this.scene, innerHeight * this.renderer.getPixelRatio());
    this.fires = [];
    for (const [d, r] of [[-2, -13], [9, 12], [15, -9], [-14, 9], [3, -19], [20, 4], [-6, 17]]) this.fires.push({ p: this.at(d, r, 0), k: 0.7 + Math.random() * 0.6 });
    for (let i = 0; i < 90; i++) this.ember(true);
    // Kamera
    this.camera.clearViewOffset && this.camera.view && this.camera.view.enabled && this.camera.clearViewOffset();
    this.look = V(); this.lookSet = false; this.shot = -1;
    this.v1 = V(); this.v2 = V(); this.v3 = V();
    // Bild und Schrift
    this.el = $('#intro');
    this.el.className = 'on'; $('#introSub').innerHTML = ''; $('#introLater').textContent = LATER;
    requestAnimationFrame(() => this.el.classList.add('go'));
    $('#introSkip').onclick = (e) => { e.stopPropagation(); this.skip(); };
    // Musik: Kampf, mit Horn
    const snd = G.snd;
    if (snd.ctx) { snd.startMusic('battle'); G.curMusic = 'battle'; }
  }
  amyChest() { return (this._ac ||= V()).copy(this.G.player.pos).addScaledVector(UP, 1.3); }
  at(d, r, u, out = new THREE.Vector3()) { return out.copy(this.A).addScaledVector(this.D, d).addScaledVector(this.R, r).addScaledVector(UP, u); }
  mood() {
    const { world, scene, sun, hemi } = this;
    world.setSkyColors('#170f2a', '#d8582e');
    scene.fog.color.set('#5a2a24'); scene.fog.near = 40; scene.fog.far = 300;
    sun.color.set('#ff8a4c'); sun.intensity = 1.8;
    hemi.color.set('#a8505a'); hemi.groundColor.set('#180c12'); hemi.intensity = 0.5;
    this.hemiBase = hemi.intensity;
    this.G.sunDir = new THREE.Vector3().addScaledVector(this.D, -0.55).addScaledVector(this.R, -0.6).addScaledVector(UP, 0.34).normalize();
    world.setWinter(false); world.setWinterTrees(false);
    world.clouds.visible = false;
    if (this.G.post) this.G.post.grade('intro');
  }
  ember(spread) {
    const p = this.at((Math.random() - 0.5) * 50, (Math.random() - 0.5) * 50, spread ? Math.random() * 8 : 0);
    this.fl.emit(2, p.x, p.y, p.z, (Math.random() - 0.5) * 0.6, 0.8 + Math.random() * 1.6, (Math.random() - 0.5) * 0.6, 3 + Math.random() * 3, 0.07, 0.04);
  }
  // Drache entlang der Flugbahn, danach auf dem Landeplatz
  placeDragon(st, dt) {
    const dr = this.dragon.root, n = PATH.length;
    let i = 0; while (i < n - 2 && st > PATH[i + 1][0]) i++;
    const [t0] = PATH[i], [t1] = PATH[i + 1];
    let w = clamp((st - t0) / (t1 - t0), 0, 1);
    if (i === n - 2) w = 1 - Math.pow(1 - w, 2);
    const u = Math.min(1, (i + w) / (n - 1));
    dr.position.copy(this.curve.getPoint(u));
    const face = Math.atan2(-this.D.x, -this.D.z);
    if (st < LAND) {
      const tg = this.curve.getTangent(Math.min(0.999, u)), th = Math.hypot(tg.x, tg.z);
      const yaw = Math.atan2(tg.x, tg.z), k = smooth(4.5, 5.6, st);
      const target = yaw + angDiff(yaw, face) * k;
      const prev = dr.rotation.y;
      dr.rotation.y = dt ? prev + angDiff(prev, target) * Math.min(1, dt * 4) : target;
      const rate = dt ? angDiff(prev, dr.rotation.y) / dt : 0;
      dr.rotation.z = lerp(dr.rotation.z, clamp(-rate * 0.5, -0.6, 0.6) * (1 - k), Math.min(1, dt * 3));
      dr.rotation.x = clamp(-Math.atan2(tg.y, th) * 0.6, -0.4, 0.4) * (1 - k) - k * 0.25 * (1 - smooth(5.6, 5.9, st));
    } else { dr.rotation.set(0, face, 0); }
  }
  once(key, t, fn) { if (this.st >= t && !this.fired.has(key)) { this.fired.add(key); fn(); } }
  skip() {
    if (this.phase === 'end' || this.phase === 'skip') return;
    this.phase = 'skip'; this.ft = 0;
    this.el.classList.add('dark');
  }
  update(dt) {
    this.rt += dt;
    if (this.phase === 'freeze' || this.phase === 'skip') return this.after(dt);
    if (this.phase === 'end') { this.wdt = 0; return; }
    // Zeitlupe beim Sprung
    const target = this.leap ? 0.2 : 1;
    this.scale += (target - this.scale) * Math.min(1, dt * 6);
    const sdt = dt * this.scale; this.st += sdt; this.wdt = sdt;
    const st = this.st, G = this.G, snd = G.snd, D = this.D, dg = this.dragon;
    // ---- Drache ----
    this.placeDragon(st, sdt);
    const ds = {};
    if (st < 4.7) Object.assign(ds, { fly: 1, flap: 1, rate: 1.05, spread: 0, tuck: 1 });
    else if (st < LAND) Object.assign(ds, { fly: 0.5, flap: 1, rate: 1.7, spread: 0, tuck: 0, neckP: -0.2 });
    else if (st < 6.15) Object.assign(ds, { fly: 0, flap: 0, spread: 1, jaw: 0.25, neckP: 0.1 });
    else if (st < 6.95) Object.assign(ds, { rear: 0.75, neckP: -0.1, jaw: 1, headP: -0.5, spread: 1 });
    else if (st < 7.35) Object.assign(ds, { rear: 0, neckP: 0.45, jaw: 0.35, glow: 1, aim: this.amyChest() });
    else if (st < 9.35) Object.assign(ds, { neckP: 0.5, jaw: 0.95, glow: 1, aim: this.amyChest() });
    else if (st < 9.9) Object.assign(ds, { neckP: 0.1, jaw: 0.15, glow: 0.2 });
    else if (st < 10.9) Object.assign(ds, { rear: 0.35, neckP: 0.05, jaw: 0.7, glow: 0.3, aim: this.amyChest() });
    else Object.assign(ds, { rear: 0, crouch: 0.25, neckP: 0.3, jaw: 1, glow: 0.9, aim: this.amyChest() });
    dg.update(sdt, ds);
    if (dg.downbeat) { const dd = dg.root.position.distanceTo(this.camera.position); snd.noise(0.45, 260, 70, 0.8, clamp(0.9 - dd / 70, 0.08, 0.7), 'lowpass', 0.06); }
    // Ereignisse
    this.once('horn', 0.25, () => snd.horn());
    this.once('land', LAND, () => {
      dg.st.crouch = 1; this.shake = 1.1; snd.thud(); snd.thud();
      const p = dg.root.position;
      for (let k = 0; k < 26; k++) { const a = k / 26 * Math.PI * 2; this.fl.emit(1, p.x + Math.cos(a) * 3, p.y + 0.3, p.z + Math.sin(a) * 3, Math.cos(a) * 6, 0.6, Math.sin(a) * 6, 1.6, 1.2, 4); }
      G.fx.dust(p.clone().setY(p.y + 0.3), 30, '#8a7a66');
    });
    this.once('roar', 6.2, () => { snd.dragonRoar(); this.shake = Math.max(this.shake, 0.7); });
    this.once('inhale', 6.95, () => snd.noise(0.4, 300, 1400, 0.7, 0.25, 'bandpass', 0.3));
    this.once('fire', 7.35, () => snd.fire(2.0));
    this.once('roar2', 10.25, () => { snd.dragonRoar(0.7); this.shake = Math.max(this.shake, 0.45); });
    // Feueratem
    const shieldC = this.v3;
    G.player.model.root.updateWorldMatrix(true, false);
    shieldC.copy(G.player.pos).addScaledVector(D, 0.7).addScaledVector(UP, 1.25);
    if (st >= 7.35 && st < 9.35) {
      const m = dg.mouth(this.v1), n = Math.round(sdt * 260);
      for (let k = 0; k < n; k++) {
        const dir = this.v2.copy(shieldC).sub(m).normalize();
        dir.x += (Math.random() - 0.5) * 0.18; dir.y += (Math.random() - 0.5) * 0.14; dir.z += (Math.random() - 0.5) * 0.18; dir.normalize();
        const sp = 19 + Math.random() * 6, j = Math.random() * 0.3;
        this.fl.emit(0, m.x + dir.x * j, m.y + dir.y * j, m.z + dir.z * j, dir.x * sp, dir.y * sp, dir.z * sp, 0.75 + Math.random() * 0.35, 0.3, 1.7 + Math.random() * 0.9);
      }
      if (Math.random() < sdt * 14) this.fl.emit(1, m.x, m.y + 0.5, m.z, (Math.random() - 0.5) * 2, 1.5, (Math.random() - 0.5) * 2, 2.2, 1, 4);
      this.hemi.intensity = this.hemiBase + 0.35 + Math.random() * 0.12;
      this.shake = Math.max(this.shake, 0.22);
      // nach dem Feuer brennt es rund um die Heldin
      if (!this.fired.has('scorch')) { this.fired.add('scorch'); for (const [d, r] of [[-0.5, -3.2], [-1.6, 3.4], [-3.5, -2.2], [-4.2, 2.6], [0.8, 4.6], [0.6, -4.8]]) this.fires.push({ p: this.at(this.amyD + d, this.amyR + r, 0), k: 0.55, from: 8.0 }); }
    } else this.hemi.intensity += (this.hemiBase - this.hemi.intensity) * Math.min(1, dt * 3);
    // brennende Stellen und Glut
    for (const f of this.fires) {
      if (f.from && st < f.from) continue;
      if (Math.random() < sdt * 22 * f.k) this.fl.emit(3, f.p.x + (Math.random() - 0.5) * 1.2 * f.k, f.p.y + 0.1, f.p.z + (Math.random() - 0.5) * 1.2 * f.k, (Math.random() - 0.5) * 0.5, 1.6 + Math.random(), (Math.random() - 0.5) * 0.5, 0.6 + Math.random() * 0.4, 0.5 * f.k + 0.3, 1.4 * f.k + 0.2);
      if (Math.random() < sdt * 1.5 * f.k) this.fl.emit(1, f.p.x, f.p.y + 1.2, f.p.z, 0.3, 1.2, 0.2, 3.5, 1.0, 3.5);
    }
    if (Math.random() < sdt * 14) this.ember(false);
    const fire = st >= 7.35 && st < 9.6;
    this.fl.update(sdt, this.A.y, fire ? { x: shieldC.x, y: shieldC.y, z: shieldC.z, r: 1.7, nx: D.x, nz: D.z, ux: this.R.x, uz: this.R.z } : null,
      () => { G.fx.sparks(shieldC.clone().addScaledVector(D, 0.4), '#ffd27a', 6, 8, D); });
    // ---- Amy ----
    this.amy(st, sdt);
    // ---- Kamera ----
    this.cam(dt);
  }
  amy(st, sdt) {
    const G = this.G, P = G.player, D = this.D;
    const s = { speed: 0, combat: st > 3.4, look: this.dragon.mouth(this.v1).clone(), block: 0 };
    if (st >= 6.95 && st < 9.8) s.block = smooth(6.95, 7.3, st) * (1 - smooth(9.35, 9.8, st));
    if (st >= 7.35 && st < 9.35) {
      this.amyD -= sdt * 0.3;
      if (Math.random() < sdt * 5) G.fx.dust(P.pos.clone().addScaledVector(D, 0.3).setY(P.pos.y + 0.1), 3, '#6a5a4a');
    }
    if (st >= 9.8 && !this.leap) {
      this.speed = Math.min(7.6, this.speed + sdt * 16);
      this.amyD += this.speed * sdt;
      s.speed = this.speed; s.combat = false;
      if (this.amyD >= 0.2) {
        // Absprung: Ziel knapp vor dem Drachenkopf
        const h = this.dragon.mouth(this.v2);
        const start = P.pos.clone();
        const top = h.clone().addScaledVector(D, -3.3); top.y = Math.max(this.A.y + 2.4, h.y - 0.7);
        this.leap = { t: 0, start, top };
        G.snd.swing(true);
      }
    }
    if (this.leap) {
      const L = this.leap; L.t += sdt;
      const k = clamp((L.t - 0.1) / 0.45, 0, 1), e = 1 - Math.pow(1 - k, 2);
      P.pos.x = lerp(L.start.x, L.top.x, e); P.pos.z = lerp(L.start.z, L.top.z, e);
      P.pos.y = L.start.y + (L.top.y - L.start.y) * (1 - Math.pow(1 - k, 2.2));
      s.action = 'leap'; s.at = clamp(L.t / 0.55, 0, 1) * 0.5; s.speed = 0;
      if (L.t >= 0.55) this.freeze();
    } else {
      const p = this.at(this.amyD, this.amyR, 0);
      P.pos.set(p.x, heightAt(p.x, p.z), p.z);
    }
    P.yaw = this.amyYaw;
    P.model.update(sdt, s); P.syncModel();
  }
  cam(dt) {
    const st = this.st, P = this.G.player.pos, D = this.D, R = this.R, cam = this.camera, dg = this.dragon;
    const pos = this.v1, look = this.v2;
    let shot, fov = 60, damp = 5;
    const mouth = dg.mouth(V());
    if (st < 4.85) {
      shot = 0;
      this.at(-15.5, -3.5, 1.4 + st * 0.25, pos);
      look.copy(dg.root.position).addScaledVector(UP, 2).lerp(this.v3.copy(P).addScaledVector(UP, 2), 0.12); damp = 3.5; fov = 62;
    } else if (st < 6.95) {
      shot = 1;
      pos.copy(P).addScaledVector(D, -7.5 + (st - 4.85) * 0.6).addScaledVector(R, -2.6).addScaledVector(UP, 1.6);
      look.copy(dg.root.position).addScaledVector(UP, 3.4).lerp(mouth, 0.5).lerp(this.v3.copy(P).addScaledVector(UP, 1.6), 0.45); fov = 68; damp = 4;
    } else if (st < 9.8) {
      shot = 2;
      const mid = this.v3.copy(P).lerp(dg.root.position, 0.42);
      pos.copy(mid).addScaledVector(R, -12).addScaledVector(D, -3.5 + (st - 6.95) * 0.9).addScaledVector(UP, 1.6);
      look.copy(P).addScaledVector(UP, 1.4).lerp(mouth, 0.4); fov = 56;
    } else if (!this.leap) {
      shot = 3;
      pos.copy(P).addScaledVector(D, -3.3).addScaledVector(R, -1.6).addScaledVector(UP, 0.9);
      look.copy(P).addScaledVector(D, 7).addScaledVector(UP, 2.6); fov = 62; damp = 8;
    } else {
      shot = 4;
      const u = smooth(0, 2.2, this.rt - (this.leapRt ??= this.rt));
      look.copy(P).addScaledVector(UP, 1.3).lerp(mouth, 0.45);
      const dir = this.v3.copy(D).multiplyScalar(-0.8).addScaledVector(R, -0.6).lerp(R.clone().negate(), u).normalize();
      pos.copy(look).addScaledVector(dir, lerp(6, 8, u)).addScaledVector(UP, lerp(0.3, -1.1, u)); fov = 52; damp = 5;
    }
    if (shot !== this.shot) { this.shot = shot; this.lookSet = false; }
    if (!this.lookSet) { this.look.copy(look); this.lookSet = true; } else this.look.lerp(look, 1 - Math.exp(-dt * damp));
    // hochkant (Handy): weiter weg, damit Drache und Heldin ins Bild passen
    const asp = innerWidth / innerHeight, wide = asp < 1.3 ? clamp(1.3 / asp, 1, 2.1) : 1;
    cam.position.copy(this.look).addScaledVector(pos.sub(this.look), wide);
    const gh = heightAt(cam.position.x, cam.position.z) + 0.4; if (cam.position.y < gh) cam.position.y = gh;
    this.shake = Math.max(0, this.shake - dt * 1.6);
    const sh = this.shake * this.shake, t = this.rt;
    cam.position.x += (Math.sin(t * 41) + Math.sin(t * 23.7) * 0.6) * sh * 0.18;
    cam.position.y += (Math.sin(t * 37.3) + Math.sin(t * 19.1) * 0.5) * sh * 0.15;
    cam.lookAt(this.look);
    if (Math.abs(cam.fov - fov) > 0.01) { cam.fov = this.fovSet ? lerp(cam.fov, fov, Math.min(1, dt * 3)) : fov; this.fovSet = true; cam.updateProjectionMatrix(); }
  }
  // Standbild: Plattenkratzer, Sepia, Untertitel
  freeze() {
    if (this.phase !== 'film') return;
    this.phase = 'freeze'; this.ft = 0; this.scale = 0; this.wdt = 0;
    const snd = this.G.snd;
    snd.scratch(); snd.stopMusic(); this.G.curMusic = null;
    this.el.classList.add('frozen');
    document.getElementById('c').classList.add('standbild');
    this.freezePos = this.camera.position.clone(); this.freezeFov = this.camera.fov;
  }
  after(dt) {
    this.ft += dt; this.wdt = 0;
    const ft = this.ft, sub = $('#introSub');
    // weißer Blitz beim Einfrieren
    const fo = this.phase === 'freeze' ? Math.max(0, 0.85 * (1 - ft / 0.45)) : 0;
    if (fo !== this.flashO) { this.flashO = fo; $('#introFlash').style.opacity = fo; }
    if (this.phase === 'skip') {
      if (ft > 0.45) this.finish();
      return;
    }
    // langsames Heranfahren im Standbild
    const k = smooth(0, 9, ft), cam = this.camera;
    cam.position.copy(this.freezePos).lerp(this.look, k * 0.06); cam.lookAt(this.look);
    cam.fov = this.freezeFov - k * 3; cam.updateProjectionMatrix();
    const [a, b] = INTRO_TEXT, cps = 30, t1 = 0.7, t2 = t1 + a.length / cps + 1.0, end2 = t2 + b.length / cps;
    const n1 = clamp(Math.floor((ft - t1) * cps), 0, a.length), n2 = clamp(Math.floor((ft - t2) * cps), 0, b.length);
    const html = (n1 ? `<span>${a.slice(0, n1)}</span>` : '') + (n2 ? `<span>${b.slice(0, n2)}</span>` : '');
    if (html !== this.subHtml) { this.subHtml = html; sub.innerHTML = html; }
    if (ft > end2 + 1.6 && !this.el.classList.contains('dark')) this.el.classList.add('dark');
    if (ft > end2 + 2.5 && !this.el.classList.contains('later')) this.el.classList.add('later');
    if (ft > end2 + 4.6) this.finish();
  }
  finish() {
    if (this.phase === 'end') return;
    this.phase = 'end';
    this.onEnd();
  }
  // Aufräumen; das schwarze Bild bleibt kurz stehen, bis das Spiel darunter bereit ist
  dispose() {
    this.scene.remove(this.dragon.root); this.dragon.dispose();
    this.fl.dispose(this.scene);
    document.getElementById('c').classList.remove('standbild');
    this.hemi.intensity = this.hemiBase; this.world.clouds.visible = true;
    const el = this.el; el.classList.add('dark'); el.classList.remove('later');
    setTimeout(() => { el.className = ''; $('#introSub').innerHTML = ''; $('#introFlash').style.opacity = 0; }, 900);
    if (this.G.snd.music && this.G.curMusic === 'battle') { this.G.snd.stopMusic(); this.G.curMusic = null; }
    this.camera.fov = 60; this.camera.updateProjectionMatrix();
  }
}
