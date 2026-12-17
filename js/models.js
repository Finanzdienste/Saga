// Prozedurale Low-Poly-Modelle: Menschen, Tiere, Waffen, Requisiten
import * as THREE from 'three';
import { GEO, Batch, TM } from './world.js';
import { clamp, lerp, ease } from './util.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

class MatSet {
  constructor() { this.m = new Map(); this.all = []; }
  get(color, emissive) {
    const k = color + (emissive || '');
    let m = this.m.get(k);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, flatShading: true });
      if (emissive) { m.emissive.set(emissive); m.userData.baseEm = new THREE.Color(emissive); m.emissiveIntensity = 1; }
      else m.userData.baseEm = new THREE.Color(0, 0, 0);
      this.m.set(k, m); this.all.push(m);
    }
    return m;
  }
  flash(c, k) {
    for (const m of this.all) { m.emissive.copy(m.userData.baseEm).lerp(c, k); }
  }
  dispose() { for (const m of this.all) m.dispose(); }
}

function bx(parent, mat, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(BOX, mat);
  m.scale.set(w, h, d); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true;
  parent.add(m);
  return m;
}
function gm(parent, geo, mat, sx, sy, sz, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat);
  m.scale.set(sx, sy, sz); m.position.set(x, y, z); m.rotation.set(rx, ry, rz);
  m.castShadow = true; parent.add(m); return m;
}
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// ---------- Waffen ----------
export function buildWeapon(type, M, parent) {
  const g = grp(parent);
  const wood = M.get('#7a5532'), dwood = M.get('#4a3020'), steel = M.get('#c9ccd1'), dsteel = M.get('#8d9096');
  if (type === 'woodsword') {
    bx(g, dwood, 0.03, 0.1, 0.03, 0, 0.02, 0); bx(g, wood, 0.12, 0.025, 0.04, 0, 0.08, 0);
    bx(g, M.get('#b08a5a'), 0.05, 0.38, 0.018, 0, 0.28, 0); bx(g, M.get('#b08a5a'), 0.03, 0.04, 0.018, 0, 0.48, 0, 0, 0, 0.785);
    g.userData.reach = 0.5;
  } else if (type === 'axe') {
    bx(g, wood, 0.028, 0.46, 0.028, 0, 0.18, 0);
    bx(g, steel, 0.02, 0.1, 0.09, 0, 0.36, 0.05); bx(g, steel, 0.02, 0.15, 0.03, 0, 0.36, 0.1);
    g.userData.reach = 0.45;
  } else if (type === 'sword') {
    bx(g, M.get('#3a2a1c'), 0.032, 0.11, 0.032, 0, 0.02, 0); bx(g, dsteel, 0.16, 0.03, 0.045, 0, 0.09, 0);
    bx(g, steel, 0.055, 0.5, 0.016, 0, 0.36, 0); bx(g, steel, 0.035, 0.05, 0.016, 0, 0.63, 0, 0, 0, 0.785);
    bx(g, M.get('#c9a046'), 0.05, 0.04, 0.05, 0, -0.04, 0);
    g.userData.reach = 0.62;
  } else if (type === 'bigaxe' || type === 'runeaxe') {
    bx(g, wood, 0.034, 0.7, 0.034, 0, 0.26, 0);
    const blade = type === 'runeaxe' ? M.get('#cfe8ff', '#3a8cff') : steel;
    bx(g, dsteel, 0.03, 0.08, 0.06, 0, 0.56, 0);
    bx(g, blade, 0.024, 0.13, 0.12, 0, 0.55, 0.08); bx(g, blade, 0.024, 0.24, 0.04, 0, 0.55, 0.15);
    if (type === 'runeaxe') bx(g, M.get('#9fd4ff', '#2f7dff'), 0.04, 0.02, 0.1, 0, 0.6, 0.06);
    g.userData.reach = 0.72;
  } else if (type === 'club') {
    gm(g, GEO.cyl6, M.get('#5a4028'), 0.07, 0.55, 0.07, 0, 0.27, 0); gm(g, GEO.cyl6, M.get('#5a4028'), 0.12, 0.3, 0.12, 0, 0.6, 0);
    for (let i = 0; i < 5; i++) bx(g, M.get('#888'), 0.03, 0.03, 0.06, Math.cos(i) * 0.06, 0.6 + (i % 3) * 0.06, Math.sin(i) * 0.06);
    g.userData.reach = 0.75;
  } else if (type === 'rustsword') {
    bx(g, M.get('#2b2b2b'), 0.03, 0.1, 0.03, 0, 0.02, 0); bx(g, M.get('#5a4a3a'), 0.14, 0.03, 0.04, 0, 0.09, 0);
    bx(g, M.get('#8a7660'), 0.05, 0.46, 0.016, 0, 0.34, 0);
    g.userData.reach = 0.58;
  } else if (type === 'spear') {
    bx(g, wood, 0.025, 1.0, 0.025, 0, 0.3, 0); gm(g, GEO.cone4, steel, 0.05, 0.14, 0.02, 0, 0.86, 0);
    g.userData.reach = 0.85;
  } else if (type === 'staff') {
    bx(g, dwood, 0.03, 0.9, 0.03, 0, 0.3, 0); gm(g, GEO.ico, M.get('#9fd4ff', '#2f6dff'), 0.07, 0.07, 0.07, 0, 0.77, 0);
    g.userData.reach = 0.4;
  } else g.userData.reach = 0.3;
  return g;
}

// ---------- Mensch ----------
const REST = { sY: 0, sX: 0, aR: [0, 0, -0.08], aL: [0, 0, 0.08], eR: -0.15, eL: -0.15, wR: 0, lunge: 0, crouch: 0, hX: 0 };
const ACT = {
  light1: [[0, { sY: -0.9, aR: [-2.3, 0, -0.6], eR: -0.6 }], [0.35, { sY: -1.0, aR: [-2.5, 0, -0.7], eR: -0.7 }], [0.55, { sY: 0.7, aR: [-0.9, 0, 0.5], eR: -0.1, wR: 0.9, lunge: 0.08 }], [0.75, { sY: 0.8, aR: [-0.6, 0, 0.6], eR: -0.2, wR: 0.9 }], [1, { sY: 0, aR: [-0.2, 0, 0], eR: -0.3 }]],
  light2: [[0, { sY: 0.8, aR: [-1.6, 0, 0.9], eR: -1.2 }], [0.35, { sY: 0.9, aR: [-1.7, 0, 1.0], eR: -1.3 }], [0.55, { sY: -0.8, aR: [-1.4, 0, -0.9], eR: -0.1, wR: 1.0, lunge: 0.08 }], [0.75, { sY: -0.85, aR: [-1.2, 0, -1.0], eR: -0.2, wR: 1.0 }], [1, { sY: 0, aR: [-0.2, 0, 0], eR: -0.3 }]],
  light3: [[0, { sX: -0.2, aR: [-2.9, 0, 0.1], eR: -0.5 }], [0.35, { sX: -0.3, aR: [-3.1, 0, 0.1], eR: -0.8 }], [0.55, { sX: 0.35, aR: [-0.6, 0, 0.1], eR: -0.1, wR: 0.6, lunge: 0.15 }], [0.75, { sX: 0.3, aR: [-0.5, 0, 0.1], eR: -0.1, wR: 0.6, lunge: 0.15 }], [1, { sX: 0, aR: [-0.2, 0, 0], eR: -0.3 }]],
  heavy: [[0, { sX: -0.1, aR: [-2.6, 0, 0.3], aL: [-2.6, 0, -0.3], eR: -0.4, eL: -0.4, crouch: -0.03 }], [0.45, { sX: -0.35, aR: [-3.2, 0, 0.2], aL: [-3.2, 0, -0.2], eR: -0.5, eL: -0.5, crouch: 0.04 }], [0.6, { sX: 0.5, aR: [-0.5, 0, 0.2], aL: [-0.5, 0, -0.2], eR: -0.1, eL: -0.1, wR: 0.7, lunge: 0.3, crouch: -0.08 }], [0.82, { sX: 0.45, aR: [-0.45, 0, 0.2], aL: [-0.45, 0, -0.2], wR: 0.7, lunge: 0.3, crouch: -0.08 }], [1, {}]],
  spin: [[0, { sY: -1.2, aR: [-1.5, 0, -1.2], eR: -0.1, crouch: -0.04 }], [0.4, { sY: -1.4, aR: [-1.5, 0, -1.3], crouch: -0.05 }], [0.7, { sY: 1.4, aR: [-1.5, 0, -1.3], wR: 1.2 }], [1, {}]],
  throw: [[0, { sY: -0.5, aR: [-2.7, 0, -0.3], eR: -0.5 }], [0.4, { sY: -0.7, aR: [-3.0, 0, -0.3], eR: -0.9 }], [0.55, { sY: 0.4, aR: [-1.0, 0, 0.2], eR: -0.1, wR: 0.8 }], [1, {}]],
  shoot: [[0, { aL: [-1.5, 0.2, -0.1], eL: 0, aR: [-1.5, 0, 0.4], eR: -1.6, sY: -0.3 }], [0.8, { aL: [-1.5, 0.2, -0.1], eL: 0, aR: [-1.4, 0, -0.3], eR: -2.0, sY: -0.4 }], [0.9, { aL: [-1.5, 0.2, -0.1], eL: 0, aR: [-1.2, 0, -0.5], eR: -0.6, sY: -0.4 }], [1, { aL: [-1.4, 0.2, -0.1], eL: 0, sY: -0.3 }]],
  cheer: [[0, {}], [0.25, { aR: [-2.9, 0, -0.4], aL: [-2.9, 0, 0.4], eR: -0.2, eL: -0.2, hX: -0.3 }], [0.75, { aR: [-3.0, 0, -0.5], aL: [-3.0, 0, 0.5], eR: -0.1, eL: -0.1, hX: -0.3 }], [1, {}]],
  lift: [[0, { crouch: -0.15, sX: 0.5, aR: [-0.7, 0, 0.2], aL: [-0.7, 0, -0.2] }], [0.5, { crouch: -0.12, sX: 0.3, aR: [-1.2, 0, 0.3], aL: [-1.2, 0, -0.3], eR: -1.4, eL: -1.4 }], [0.8, { crouch: 0, sX: -0.1, aR: [-3.0, 0, 0.35], aL: [-3.0, 0, -0.35], eR: -0.2, eL: -0.2 }], [1, { crouch: 0, sX: -0.1, aR: [-3.0, 0, 0.35], aL: [-3.0, 0, -0.35], eR: -0.2, eL: -0.2 }]],
  talk: [[0, {}], [0.3, { aR: [-0.6, 0, -0.3], eR: -1.0 }], [0.6, { aR: [-0.5, 0, -0.4], eR: -1.2 }], [1, {}]],
  leap: [[0, { crouch: -0.1, sX: 0.2, aR: [-2.8, 0, 0.2], aL: [-2.8, 0, -0.2] }], [0.5, { crouch: 0.0, sX: -0.3, aR: [-3.2, 0, 0.2], aL: [-3.2, 0, -0.2] }], [0.75, { sX: 0.6, aR: [-0.5, 0, 0.2], aL: [-0.5, 0, -0.2], wR: 0.7, crouch: -0.1 }], [1, {}]],
};
const KEYS = ['sY', 'sX', 'eR', 'eL', 'wR', 'lunge', 'crouch', 'hX'];
function sampleAct(name, t, out) {
  const keys = ACT[name]; if (!keys) return out;
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1];
  const u = ease(clamp((t - t0) / (t1 - t0 || 1), 0, 1));
  for (const k of KEYS) out[k] = lerp(a[k] ?? REST[k], b[k] ?? REST[k], u);
  for (const k of ['aR', 'aL']) { const A = a[k] || REST[k], B = b[k] || REST[k]; out[k] = [lerp(A[0], B[0], u), lerp(A[1], B[1], u), lerp(A[2], B[2], u)]; }
  return out;
}

export class Humanoid {
  constructor(o) {
    this.o = Object.assign({ skin: '#e8b996', hair: '#d9b45a', hairStyle: 'short', tunic: '#7a6a55', pants: '#5a4a3a', boots: '#3d2b1d', belt: '#3a2a1c', headRatio: 0.135, width: 1, weapon: null }, o);
    this.M = new MatSet();
    this.root = new THREE.Group();
    this.phase = 0; this.t = Math.random() * 10;
    this.build();
    this.setBuild(this.o.width);
  }
  build() {
    const o = this.o, M = this.M;
    const hr = o.headRatio, torsoH = 0.3 - (hr - 0.135) * 0.3, legH = 1 - hr - 0.02 - torsoH - 0.03;
    this.dim = { hr, torsoH, legH, thigh: legH * 0.5, shin: legH * 0.5, upper: 0.17 - (hr - 0.135) * 0.25, lower: 0.155 - (hr - 0.135) * 0.25 };
    const D = this.dim;
    const skin = M.get(o.skin), tunic = M.get(o.tunic), pants = M.get(o.pants), boots = M.get(o.boots), hair = M.get(o.hair);
    this.body = grp(this.root, 0, 0.5, 0);
    const inner = grp(this.body, 0, -0.5, 0);
    this.hips = grp(inner, 0, D.legH, 0);
    this.hipsMesh = bx(this.hips, o.armor === 'mail' ? M.get('#8f939a') : tunic, 0.2, 0.08, 0.13, 0, 0.01, 0);
    // Beine
    this.legs = [];
    for (const s of [-1, 1]) {
      const L = grp(this.hips, s * 0.055, 0, 0);
      const th = bx(L, pants, 0.085, D.thigh, 0.09, 0, -D.thigh / 2, 0);
      const K = grp(L, 0, -D.thigh, 0);
      const sh = bx(K, pants, 0.075, D.shin * 0.6, 0.08, 0, -D.shin * 0.3, 0);
      const bo = bx(K, boots, 0.085, D.shin * 0.45, 0.095, 0, -D.shin * 0.75, 0.005);
      bx(K, boots, 0.08, 0.03, 0.13, 0, -D.shin + 0.015, 0.025);
      this.legs.push({ L, K, meshes: [th, sh, bo] });
    }
    // Rumpf
    this.spine = grp(this.hips, 0, 0.03, 0);
    this.torso = bx(this.spine, tunic, 0.25, D.torsoH, 0.13, 0, D.torsoH / 2, 0);
    this.torsoParts = [this.torso];
    if (o.female && hr < 0.16) this.torsoParts.push(bx(this.spine, tunic, 0.2, 0.07, 0.05, 0, D.torsoH * 0.68, 0.07));
    this.belt = bx(this.spine, M.get(o.belt), 0.26, 0.035, 0.14, 0, 0.02, 0); this.torsoParts.push(this.belt);
    if (o.armor === 'leather') {
      this.torsoParts.push(bx(this.spine, M.get('#6a4a2c'), 0.265, D.torsoH * 0.75, 0.145, 0, D.torsoH * 0.5, 0));
      this.torsoParts.push(bx(this.spine, M.get('#3e2a18'), 0.04, D.torsoH * 0.8, 0.15, 0.06, D.torsoH * 0.5, 0, 0, 0, 0.5));
    }
    if (o.armor === 'mail') {
      this.torsoParts.push(bx(this.spine, M.get('#8f939a'), 0.27, D.torsoH * 0.95, 0.15, 0, D.torsoH * 0.5, 0));
      this.skirt = bx(this.hips, M.get('#80848b'), 0.22, 0.12, 0.15, 0, -0.04, 0);
    }
    if (o.apron) this.torsoParts.push(bx(this.spine, M.get(o.apron), 0.2, D.torsoH * 0.9, 0.02, 0, D.torsoH * 0.45, 0.075));
    if (o.fur) for (const s of [-1, 1]) this.torsoParts.push(bx(this.spine, M.get(o.fur), 0.12, 0.06, 0.16, s * 0.1, D.torsoH - 0.01, 0, 0, 0, s * 0.25));
    if (o.cloak) {
      this.cloakP = grp(this.spine, 0, D.torsoH - 0.01, -0.07);
      const cl = D.torsoH + D.legH * 0.38;
      this.cloak = bx(this.cloakP, M.get(o.cloak), 0.21, cl, 0.018, 0, -cl / 2, -0.01);
      bx(this.cloakP, M.get(o.cloak), 0.15, 0.06, 0.02, 0, -cl - 0.02, -0.012);
      if (o.fur) bx(this.cloakP, M.get(o.fur), 0.3, 0.05, 0.06, 0, 0, 0.02);
    }
    // Kopf
    this.neck = grp(this.spine, 0, D.torsoH, 0);
    bx(this.neck, skin, 0.06, 0.03, 0.06, 0, 0.01, 0);
    this.head = grp(this.neck, 0, 0.02, 0);
    const hw = hr * 0.8, hd = hr * 0.88;
    this.headMesh = bx(this.head, skin, hw, hr, hd, 0, hr / 2, 0);
    const eyeM = o.glowEyes ? M.get('#9ff3ff', '#4fe0ff') : M.get('#2a2018');
    for (const s of [-1, 1]) bx(this.head, eyeM, hw * 0.16, hr * 0.09, 0.01, s * hw * 0.22, hr * 0.52, hd / 2 + 0.004);
    bx(this.head, M.get(shade(o.skin, -0.08)), hw * 0.14, hr * 0.16, 0.03, 0, hr * 0.38, hd / 2 + 0.01);
    if (!o.beard) bx(this.head, M.get('#a8655a'), hw * 0.3, hr * 0.04, 0.01, 0, hr * 0.2, hd / 2 + 0.004);
    if (o.warpaint) bx(this.head, M.get('#2a5fa8'), hw * 1.02, hr * 0.1, hd * 1.02, 0, hr * 0.52, 0.002);
    if (o.eyepatch) { bx(this.head, M.get('#1b1b1b'), hw * 0.24, hr * 0.16, 0.012, hw * 0.22, hr * 0.52, hd / 2 + 0.006); bx(this.head, M.get('#1b1b1b'), hw * 1.02, 0.008, hd * 1.02, 0, hr * 0.6, 0, 0, 0, 0.35); }
    // Haare
    const hs = o.hairStyle;
    if (hs !== 'bald') {
      bx(this.head, hair, hw * 1.08, hr * 0.28, hd * 1.08, 0, hr * 0.9, 0);
      bx(this.head, hair, hw * 1.08, hr * 0.7, hd * 0.3, 0, hr * 0.62, -hd * 0.42);
      bx(this.head, hair, hw * 0.12, hr * 0.5, hd * 0.7, -hw * 0.52, hr * 0.66, -hd * 0.1);
      bx(this.head, hair, hw * 0.12, hr * 0.5, hd * 0.7, hw * 0.52, hr * 0.66, -hd * 0.1);
    }
    this.braids = [];
    if (hs === 'braids' || hs === 'pigtails') {
      const n = hs === 'braids' ? 5 : 2, seg = hs === 'braids' ? hr * 0.32 : hr * 0.25;
      for (const s of [-1, 1]) {
        const B = grp(this.head, s * hw * 0.42, hr * 0.45, -hd * 0.35);
        let p = B;
        for (let i = 0; i < n; i++) {
          const q = grp(p, 0, i === 0 ? 0 : -seg, 0);
          bx(q, hair, hr * 0.17 - i * 0.004, seg * 1.05, hr * 0.17 - i * 0.004, 0, -seg / 2, 0);
          p = q;
        }
        bx(p, M.get('#7a3b2a'), hr * 0.15, hr * 0.06, hr * 0.15, 0, -seg, 0);
        B.rotation.z = s * 0.15; this.braids.push(B);
      }
    }
    if (hs === 'long') bx(this.head, hair, hw * 1.05, hr * 1.4, hd * 0.25, 0, hr * 0.15, -hd * 0.45);
    if (hs === 'bun') gm(this.head, GEO.sph, hair, hr * 0.4, hr * 0.4, hr * 0.4, 0, hr * 0.95, -hd * 0.45);
    if (o.beard) {
      const bm = M.get(o.beardColor || o.hair);
      bx(this.head, bm, hw * 0.9, hr * 0.38, hd * 0.25, 0, hr * 0.18, hd * 0.42);
      bx(this.head, bm, hw * 0.6, hr * (o.longBeard ? 0.9 : 0.35), hd * 0.22, 0, hr * (o.longBeard ? -0.15 : 0.02), hd * 0.45);
      bx(this.head, bm, hw * 0.5, hr * 0.08, 0.02, 0, hr * 0.32, hd / 2 + 0.01);
    }
    if (o.helmet) {
      const hm = M.get(o.helmet === 'rust' ? '#7d6a55' : '#9aa0a8');
      gm(this.head, GEO.sph, hm, hw * 1.2, hr * 0.85, hd * 1.2, 0, hr * 0.78, 0);
      bx(this.head, hm, hw * 1.18, hr * 0.1, hd * 1.18, 0, hr * 0.7, 0);
      bx(this.head, hm, hw * 0.1, hr * 0.38, 0.03, 0, hr * 0.5, hd / 2 + 0.02);
      if (o.helmet === 'raven') for (const s of [-1, 1]) bx(this.head, M.get('#151515'), 0.02, hr * 0.5, hr * 0.35, s * hw * 0.62, hr * 1.05, -hd * 0.1, 0.4, 0, s * 0.5);
      if (o.helmet === 'crown') for (let i = -2; i <= 2; i++) bx(this.head, M.get('#d9b44a'), 0.02, hr * 0.2, 0.02, i * hw * 0.2, hr * 1.12, hd * 0.5);
    }
    if (o.hood) gm(this.head, GEO.sph, M.get(o.hood), hw * 1.3, hr * 1.1, hd * 1.3, 0, hr * 0.68, -hd * 0.05);
    // Arme
    this.arms = [];
    for (const s of [-1, 1]) {
      const A = grp(this.spine, s * 0.15, D.torsoH - 0.03, 0);
      const sleeve = o.armor === 'mail' ? M.get('#8f939a') : tunic;
      const up = bx(A, sleeve, 0.065, D.upper, 0.07, 0, -D.upper / 2, 0);
      const E = grp(A, 0, -D.upper, 0);
      const lo = bx(E, o.bracers ? M.get(o.bracers) : skin, 0.055, D.lower, 0.06, 0, -D.lower / 2, 0);
      const H = grp(E, 0, -D.lower, 0);
      const hand = bx(H, skin, 0.055, 0.06, 0.065, 0, -0.025, 0);
      this.arms.push({ A, E, H, meshes: [up, lo, hand] });
    }
    // Waffe rechts
    this.armR = this.arms[0]; this.armL = this.arms[1];
    this.wrist = grp(this.armR.H, 0, -0.04, 0);
    this.wrist.rotation.x = Math.PI / 2;
    if (o.weapon) { this.weapon = buildWeapon(o.weapon, M, this.wrist); this.reach = this.weapon.userData.reach; } else this.reach = 0.25;
    if (o.bow) {
      const bw = grp(this.armL.H, 0, -0.04, 0); bw.rotation.x = Math.PI / 2;
      const wood = M.get('#6b4a2a');
      for (let i = -3; i <= 3; i++) bx(bw, wood, 0.02, 0.1, 0.02, 0, i * 0.09, -Math.abs(i) * Math.abs(i) * 0.008 + 0.06, -i * 0.15, 0, 0);
      bx(bw, M.get('#ddd'), 0.004, 0.6, 0.004, 0, 0, -0.02);
    }
    // Schild (am Rumpf, Pose gesteuert)
    if (o.shield) {
      this.shieldP = grp(this.spine, 0, 0, 0);
      const sh = grp(this.shieldP);
      const c1 = M.get(o.shield), c2 = M.get(o.shield2 || '#e8dcc0');
      const disc = gm(sh, GEO.cyl8, c1, 0.42, 0.03, 0.42, 0, 0, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 4; i++) bx(sh, c2, 0.04, 0.4, 0.034, 0, 0, 0.002, 0, 0, (i / 4) * Math.PI);
      gm(sh, GEO.sph, M.get('#b0b4ba'), 0.08, 0.08, 0.06, 0, 0, 0.02);
      this.shieldMesh = sh; this.shieldDisc = disc;
    }
    this.root.traverse((m) => { if (m.isMesh) { m.castShadow = true; } });
  }
  setBuild(w) {
    this.w = w;
    const W = w, L = Math.pow(w, 1.15), D = this.dim;
    for (const p of this.torsoParts) { p.scale.x = (p.userData.bx ??= p.scale.x) * W; p.scale.z = (p.userData.bz ??= p.scale.z) * Math.pow(W, 0.8); p.position.x = (p.userData.px ??= p.position.x) * W; p.position.z = (p.userData.pz ??= p.position.z) * Math.pow(W, 0.8); }
    this.hipsMesh.scale.x = 0.2 * Math.pow(W, 0.9); this.hipsMesh.scale.z = 0.13 * Math.pow(W, 0.8);
    if (this.skirt) { this.skirt.scale.x = 0.22 * W; this.skirt.scale.z = 0.15 * Math.pow(W, 0.8); }
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      this.legs[i].L.position.x = s * 0.055 * Math.pow(W, 0.9);
      for (const m of this.legs[i].meshes) { m.scale.x = (m.userData.bx ??= m.scale.x) * L; m.scale.z = (m.userData.bz ??= m.scale.z) * L; }
      this.arms[i].A.position.x = s * (0.15 * W);
      for (const m of this.arms[i].meshes) { m.scale.x = (m.userData.bx ??= m.scale.x) * L; m.scale.z = (m.userData.bz ??= m.scale.z) * L; }
    }
    if (this.cloak) { this.cloak.scale.x = 0.21 * W; }
    if (this.shieldP) this.shieldScaleW = W;
  }
  setHeight(h) { this.root.scale.setScalar(h); this.h = h; }
  flash(color, k) { this.M.flash(color, k); }
  // s: {speed, action, at, block, hurt, dead, roll, airborne}
  update(dt, s) {
    this.t += dt;
    const P = { ...REST, aR: [...REST.aR], aL: [...REST.aL] };
    const speed = s.speed || 0;
    const h = this.h || 1.8;
    this.phase += dt * speed * 4.2 / Math.max(0.6, h * 0.55);
    const mv = clamp(speed / 3, 0, 1), run = clamp((speed - 3) / 4, 0, 1);
    const sw = Math.sin(this.phase), amp = 0.5 * mv + 0.35 * run;
    let lL = sw * amp, lR = -sw * amp;
    let kL = Math.max(0, -Math.cos(this.phase)) * (0.5 * mv + 0.6 * run), kR = Math.max(0, Math.cos(this.phase)) * (0.5 * mv + 0.6 * run);
    P.aR = [-lL * 0.9, 0, -0.08 - run * 0.1]; P.aL = [-lR * 0.9, 0, 0.08 + run * 0.1];
    P.eR = -0.15 - run * 0.8; P.eL = -0.15 - run * 0.8;
    P.sX = run * 0.18; P.sY = sw * 0.08 * mv;
    let bob = Math.abs(Math.cos(this.phase)) * 0.015 * mv;
    // Atmen
    P.sX += Math.sin(this.t * 2) * 0.015;
    if (s.action && ACT[s.action]) {
      const A = sampleAct(s.action, s.at || 0, { ...REST });
      const k = 1;
      for (const key of KEYS) P[key] = lerp(P[key], A[key], k);
      const twoHand = s.action === 'heavy' || s.action === 'cheer' || s.action === 'lift' || s.action === 'leap' || s.action === 'shoot';
      P.aR = A.aR; if (twoHand || ACT[s.action].some(([, v]) => v.aL)) P.aL = A.aL;
    }
    if (s.block > 0) {
      const b = s.block;
      if (this.shieldP) { P.aL = mix3(P.aL, [-1.2, 0, -0.35], b); P.eL = lerp(P.eL, -0.9, b); }
      else { P.aR = mix3(P.aR, [-1.3, 0, 0.5], b); P.eR = lerp(P.eR, -1.1, b); P.wR = lerp(P.wR, 0.9, b); }
    }
    if (s.hurt > 0) { P.sX -= 0.35 * s.hurt; P.hX -= 0.3 * s.hurt; }
    // anwenden
    this.spine.rotation.set(P.sX, P.sY, 0);
    this.head.rotation.set(P.hX - P.sX * 0.5, -P.sY * 0.4, 0);
    this.armR.A.rotation.set(P.aR[0], P.aR[1], P.aR[2]); this.armR.E.rotation.x = P.eR;
    this.armL.A.rotation.set(P.aL[0], P.aL[1], P.aL[2]); this.armL.E.rotation.x = P.eL;
    this.wrist.rotation.x = Math.PI / 2 + P.wR;
    this.legs[0].L.rotation.x = lR; this.legs[1].L.rotation.x = lL;
    this.legs[0].K.rotation.x = kR; this.legs[1].K.rotation.x = kL;
    if (s.action === 'heavy' || s.action === 'leap' || s.action === 'lift') { const c = -P.crouch * 6; for (const l of this.legs) { l.L.rotation.x = -c * 0.6; l.K.rotation.x = c * 1.2; } }
    // Schild
    if (this.shieldP) {
      const b = s.block || 0, D = this.dim, W = this.shieldScaleW || 1;
      this.shieldP.position.set(lerp(0.19 * W, 0.04, b), lerp(D.torsoH * 0.35, D.torsoH * 0.6, b), lerp(-0.01, 0.17 * W, b));
      this.shieldP.rotation.set(0, lerp(Math.PI / 2 - 0.15, 0, b), 0);
      this.shieldP.scale.setScalar(lerp(1, 1.05, b));
    }
    // Zöpfe schwingen
    for (const B of this.braids) B.rotation.x = 0.25 + Math.sin(this.t * 3 + this.phase) * 0.08 * (0.3 + mv) + run * 0.4;
    if (this.cloakP) this.cloakP.rotation.x = 0.08 + run * 0.5 + mv * 0.15 + Math.sin(this.t * 2.3) * 0.04;
    // Körper
    let by = 0.5 + bob + P.crouch, bz = P.lunge, rx = 0;
    if (s.roll > 0) { rx = s.roll * Math.PI * 2; by = 0.5 - Math.sin(s.roll * Math.PI) * 0.22; for (const l of this.legs) l.K.rotation.x = 1.6 * Math.sin(s.roll * Math.PI); }
    if (s.dead > 0) { rx = -Math.PI / 2 * ease(s.dead); by = 0.5 - 0.42 * ease(s.dead); }
    this.body.position.set(0, by, bz);
    this.body.rotation.x = rx;
  }
  dispose() { this.M.dispose(); }
}
const mix3 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }

// ---------- Vierbeiner ----------
export class Quad {
  constructor(o) {
    this.o = Object.assign({ len: 1, legH: 0.45, bodyH: 0.4, bodyW: 0.35, color: '#777', color2: '#aaa', head: 0.3, snout: 0.15 }, o);
    this.M = new MatSet(); this.root = new THREE.Group(); this.t = Math.random() * 10; this.phase = 0;
    const O = this.o, M = this.M, c = M.get(O.color), c2 = M.get(O.color2), dark = M.get('#1d1612');
    this.body = grp(this.root, 0, O.legH + O.bodyH / 2, 0);
    bx(this.body, c, O.bodyW, O.bodyH, O.len, 0, 0, 0);
    if (O.wool) { for (let i = 0; i < 6; i++) gm(this.body, GEO.ico, M.get('#f1ede4'), O.bodyW * 1.1, O.bodyH * 1.1, O.len * 0.45, 0, 0.03, (i / 5 - 0.5) * O.len * 0.6); }
    if (O.mane) bx(this.body, M.get(O.mane), O.bodyW * 1.1, O.bodyH * 0.5, O.len * 0.4, 0, O.bodyH * 0.35, O.len * 0.25);
    if (O.hump) bx(this.body, c, O.bodyW * 0.9, O.bodyH * 0.35, O.len * 0.35, 0, O.bodyH * 0.55, O.len * 0.2);
    bx(this.body, c2, O.bodyW * 0.8, O.bodyH * 0.2, O.len * 0.8, 0, -O.bodyH * 0.45, 0);
    this.headP = grp(this.body, 0, O.bodyH * 0.25, O.len / 2);
    const H = O.head;
    bx(this.headP, c, H * 0.85, H * 0.8, H, 0, 0, H * 0.4);
    bx(this.headP, c2, H * 0.5, H * 0.4, O.snout + 0.02, 0, -H * 0.15, H * 0.9 + O.snout / 2 - 0.05);
    bx(this.headP, dark, H * 0.2, H * 0.14, 0.03, 0, -H * 0.05, H * 0.9 + O.snout);
    for (const s of [-1, 1]) {
      bx(this.headP, O.glow ? M.get('#ffef8a', '#ffb000') : dark, 0.035, 0.035, 0.02, s * H * 0.28, H * 0.12, H * 0.9);
      if (O.ears) bx(this.headP, c, H * 0.18, H * 0.35, 0.05, s * H * 0.28, H * 0.5, H * 0.25, 0, 0, s * 0.2);
      if (O.roundEars) gm(this.headP, GEO.sph, c, H * 0.25, H * 0.25, H * 0.12, s * H * 0.35, H * 0.4, H * 0.2);
      if (O.tusks) bx(this.headP, M.get('#f1ead6'), 0.03, 0.12, 0.03, s * H * 0.25, -H * 0.05, H * 0.95 + O.snout * 0.8, 0.5, 0, 0);
    }
    this.legsArr = [];
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const L = grp(this.body, sx * O.bodyW * 0.32, -O.bodyH * 0.3, sz * O.len * 0.38);
      bx(L, c, O.bodyW * 0.24, O.legH + O.bodyH * 0.2, O.bodyW * 0.26, 0, -(O.legH + O.bodyH * 0.2) / 2 + 0.02, 0);
      bx(L, dark, O.bodyW * 0.25, 0.05, O.bodyW * 0.3, 0, -O.legH - O.bodyH * 0.1 + 0.03, 0.01);
      this.legsArr.push(L);
    }
    if (O.tail) { this.tail = grp(this.body, 0, O.bodyH * 0.25, -O.len / 2); bx(this.tail, O.tailColor ? M.get(O.tailColor) : c, O.bodyW * 0.22, O.bodyW * 0.22, O.tail, 0, 0, -O.tail / 2); this.tail.rotation.x = 0.6; }
    this.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }
  setHeight(s) { this.root.scale.setScalar(s); this.h = s; }
  flash(c, k) { this.M.flash(c, k); }
  update(dt, s) {
    this.t += dt;
    const speed = s.speed || 0, O = this.o, sc = this.h || 1;
    this.phase += dt * speed * 5 / Math.max(0.4, sc * O.legH * 2.2);
    const amp = clamp(speed / 3, 0, 1) * 0.7;
    const sw = Math.sin(this.phase);
    this.legsArr[0].rotation.x = sw * amp; this.legsArr[3].rotation.x = sw * amp;
    this.legsArr[1].rotation.x = -sw * amp; this.legsArr[2].rotation.x = -sw * amp;
    let hx = Math.sin(this.t * 1.5) * 0.05, bodyX = 0, by = O.legH + O.bodyH / 2 + Math.abs(Math.cos(this.phase)) * 0.03 * amp, bz = 0, rz = 0;
    if (s.action === 'bite') { const a = s.at; const k = a < 0.45 ? -0.4 * ease(a / 0.45) : a < 0.65 ? lerp(-0.4, 0.5, ease((a - 0.45) / 0.2)) : lerp(0.5, 0, ease((a - 0.65) / 0.35)); hx = k; bz = Math.max(0, k) * O.len * 0.4; bodyX = -k * 0.15; }
    if (s.action === 'rear') { const a = s.at; const k = a < 0.55 ? ease(a / 0.55) : a < 0.7 ? 1 - ease((a - 0.55) / 0.15) : 0; bodyX = -k * 0.9; by += k * O.len * 0.25; for (const i of [0, 1]) this.legsArr[i].rotation.x = -k * 1.2; }
    if (s.action === 'charge') { hx = 0.35; }
    if (s.action === 'paw') { this.legsArr[0].rotation.x = Math.sin(this.t * 14) * 0.6; hx = 0.3; bodyX = 0.08; }
    if (s.action === 'peck') { hx = Math.max(0, Math.sin(this.t * 10)) * 0.8; }
    if (s.hurt > 0) bodyX += 0.15 * s.hurt;
    if (s.dead > 0) { rz = (Math.PI / 2) * ease(s.dead); by = lerp(by, O.bodyW * 0.5, ease(s.dead)); }
    this.headP.rotation.x = hx;
    this.body.position.set(0, by, bz); this.body.rotation.set(bodyX, 0, rz);
    if (this.tail) this.tail.rotation.y = Math.sin(this.t * (speed > 0.5 ? 9 : 3)) * 0.4;
  }
  dispose() { this.M.dispose(); }
}

// ---------- Huhn ----------
export class Chicken {
  constructor(color = '#f3efe6') {
    this.M = new MatSet(); this.root = new THREE.Group(); this.t = Math.random() * 10; this.phase = 0;
    const M = this.M, c = M.get(color);
    this.body = grp(this.root, 0, 0.22, 0);
    bx(this.body, c, 0.2, 0.18, 0.26);
    bx(this.body, c, 0.12, 0.14, 0.08, 0, 0.06, -0.15, -0.5, 0, 0);
    this.wings = [bx(this.body, M.get('#e2dccf'), 0.03, 0.12, 0.18, -0.11, 0.01, 0), bx(this.body, M.get('#e2dccf'), 0.03, 0.12, 0.18, 0.11, 0.01, 0)];
    this.head = grp(this.body, 0, 0.1, 0.12);
    bx(this.head, c, 0.1, 0.12, 0.1, 0, 0.05, 0);
    bx(this.head, M.get('#e8a43a'), 0.04, 0.03, 0.06, 0, 0.05, 0.07);
    bx(this.head, M.get('#d6352c'), 0.03, 0.05, 0.07, 0, 0.13, 0);
    for (const s of [-1, 1]) bx(this.head, M.get('#111'), 0.02, 0.02, 0.02, s * 0.05, 0.07, 0.03);
    this.legs = [];
    for (const s of [-1, 1]) { const L = grp(this.body, s * 0.05, -0.08, 0); bx(L, M.get('#e8a43a'), 0.025, 0.14, 0.025, 0, -0.07, 0); this.legs.push(L); }
    this.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }
  setHeight(s) { this.root.scale.setScalar(s); }
  flash(c, k) { this.M.flash(c, k); }
  update(dt, s) {
    this.t += dt; const sp = s.speed || 0;
    this.phase += dt * sp * 9;
    this.legs[0].rotation.x = Math.sin(this.phase) * 0.8 * Math.min(1, sp);
    this.legs[1].rotation.x = -Math.sin(this.phase) * 0.8 * Math.min(1, sp);
    const flap = sp > 2 ? Math.sin(this.t * 30) * 0.8 : 0;
    this.wings[0].rotation.z = flap; this.wings[1].rotation.z = -flap;
    this.head.rotation.x = sp < 0.3 ? Math.max(0, Math.sin(this.t * 4)) * 0.9 : -0.2;
    this.body.position.y = 0.22 + Math.abs(Math.sin(this.phase)) * 0.03;
    if (s.dead > 0) this.body.rotation.z = s.dead * 1.5;
  }
  dispose() { this.M.dispose(); }
}

// ---------- Langschiff ----------
export function buildShip(sail = ['#b8322a', '#efe6cf']) {
  const b = new Batch();
  const L = 18, N = 18;
  for (let i = 0; i < N; i++) {
    const t = (i + 0.5) / N - 0.5, z = t * L;
    const w = 4.2 * (1 - Math.pow(Math.abs(t * 2), 2.2)) + 0.4;
    const rise = Math.pow(Math.abs(t * 2), 3) * 1.6;
    b.box(w * 0.9, 0.3, L / N + 0.05, 0, rise - 0.2, z, '#5d4129');
    for (const s of [-1, 1]) {
      b.box(0.18, 1.2, L / N + 0.08, s * w / 2, rise + 0.35, z, i % 2 ? '#6b4a2f' : '#5a3d26', 0, 0, s * 0.25);
      if (i > 2 && i < N - 3 && i % 2 === 0) b.geo('cyl8', 0.9, 0.08, 0.9, s * (w / 2 + 0.12), rise + 0.7, z, ['#b8322a', '#e8d8b0', '#2c5d8a', '#d7a23a'][i % 4], 0, 0, Math.PI / 2);
    }
    if (i > 3 && i < N - 4 && i % 3 === 0) b.box(w * 0.8, 0.12, 0.5, 0, rise + 0.25, z, '#7a5532');
  }
  // Steven mit Drachenkopf
  for (const s of [-1, 1]) {
    for (let k = 0; k < 6; k++) {
      const a = k / 5;
      b.box(0.3, 0.6, 0.5, 0, 1.5 + a * 2.6, s * (L / 2 + 0.3 + Math.sin(a * 1.4) * 1.2), '#5a3d26', s * (0.4 - a * 0.9), 0, 0);
    }
    if (s > 0) { b.box(0.5, 0.5, 1.0, 0, 4.4, L / 2 + 1.9, '#3d6b3a'); b.box(0.35, 0.2, 0.5, 0, 4.2, L / 2 + 2.5, '#d7a23a'); b.box(0.6, 0.3, 0.2, 0, 4.75, L / 2 + 1.6, '#3d6b3a'); }
    else b.geo('cone4', 0.4, 0.8, 0.4, 0, 4.4, -L / 2 - 1.6, '#5a3d26', -0.6, 0, 0);
  }
  b.box(0.3, 9, 0.3, 0, 4.6, 0.5, '#5a3d26');
  b.box(9, 0.25, 0.25, 0, 8.6, 0.6, '#4a3020');
  for (let k = 0; k < 6; k++) b.box(8.6 / 6 + 0.01, 6, 0.08, -4.3 + (k + 0.5) * 8.6 / 6, 5.5, 0.75, sail[k % 2]);
  const g = new THREE.Group();
  g.add(b.mesh());
  return g;
}

// ---------- Requisiten ----------
export function buildDummy() {
  const M = new MatSet(), g = new THREE.Group();
  bx(g, M.get('#5a3d26'), 0.15, 1.6, 0.15, 0, 0.8, 0);
  const top = grp(g, 0, 1.0, 0);
  bx(top, M.get('#c9b07a'), 0.5, 0.7, 0.35, 0, 0.1, 0);
  bx(top, M.get('#5a3d26'), 1.2, 0.1, 0.1, 0, 0.3, 0);
  gm(top, GEO.sph, M.get('#c9b07a'), 0.34, 0.34, 0.34, 0, 0.68, 0);
  bx(top, M.get('#7a3b2a'), 0.36, 0.05, 0.36, 0, 0.6, 0);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, top, M };
}
export function buildTarget() {
  const M = new MatSet(), g = new THREE.Group();
  for (const s of [-0.5, 0.5]) bx(g, M.get('#5a3d26'), 0.12, 1.6, 0.12, s, 0.8, -0.1, -0.15, 0, 0);
  const face = grp(g, 0, 1.4, 0);
  gm(face, GEO.cyl8, M.get('#e8dcc0'), 1.3, 0.12, 1.3, 0, 0, 0, Math.PI / 2, 0, 0);
  gm(face, GEO.cyl8, M.get('#b8322a'), 0.9, 0.13, 0.9, 0, 0, 0.005, Math.PI / 2, 0, 0);
  gm(face, GEO.cyl8, M.get('#e8dcc0'), 0.5, 0.14, 0.5, 0, 0, 0.01, Math.PI / 2, 0, 0);
  gm(face, GEO.cyl8, M.get('#b8322a'), 0.2, 0.15, 0.2, 0, 0, 0.015, Math.PI / 2, 0, 0);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, face, M };
}
export function buildLogPile() {
  const M = new MatSet(), g = new THREE.Group();
  const c = M.get('#7a5532'), e = M.get('#c9a26a');
  for (let r = 0; r < 3; r++) for (let i = 0; i < 4 - r; i++) {
    const x = (i - (3 - r) / 2) * 0.32;
    gm(g, GEO.cyl6, c, 0.3, 1.2, 0.3, x, 0.16 + r * 0.27, 0, Math.PI / 2, 0, 0);
    gm(g, GEO.cyl6, e, 0.26, 0.02, 0.26, x, 0.16 + r * 0.27, 0.6, Math.PI / 2, 0, 0);
  }
  bx(g, M.get('#5a3d26'), 0.5, 0.3, 0.5, 0.9, 0.15, 0);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, M };
}
export function buildCage() {
  const M = new MatSet(), g = new THREE.Group(), w = M.get('#5a3d26');
  bx(g, w, 2, 0.15, 2, 0, 0.07, 0); bx(g, w, 2, 0.15, 2, 0, 2.2, 0);
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { bx(g, w, 0.1, 2.1, 0.1, -0.9 + i * 0.36, 1.1, s * 0.95); if (i > 0 && i < 5) bx(g, w, 0.1, 2.1, 0.1, -0.95 * s, 1.1, -0.9 + i * 0.36); }
  const door = grp(g, 0.95, 0, -0.9);
  for (let i = 0; i < 4; i++) bx(door, w, 0.1, 2.1, 0.1, 0, 1.1, 0.12 + i * 0.45);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, door, M };
}
export function buildRuneStone(big = true) {
  const M = new MatSet(), g = new THREE.Group();
  const s = big ? 1 : 0.45;
  gm(g, GEO.rock, M.get('#7e7f7a'), 1.3 * s, 3.2 * s, 0.8 * s, 0, 1.4 * s, 0);
  const glow = M.get('#2a3550', '#000000');
  const runes = grp(g, 0, 0, 0.36 * s);
  for (let i = 0; i < 5; i++) bx(runes, glow, 0.08 * s, 0.32 * s, 0.03, (i % 2 ? 0.12 : -0.12) * s, (0.8 + i * 0.42) * s, 0, 0, 0, i % 2 ? 0.5 : -0.5);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, glow, M };
}
export function buildGate() {
  const M = new MatSet(), g = new THREE.Group();
  const w = M.get('#4e3622'), iron = M.get('#3a3a3a');
  const doors = [];
  for (const s of [-1, 1]) {
    const d = grp(g, s * 2.8, 0, 0);
    for (let i = 0; i < 5; i++) bx(d, w, 0.55, 5.2, 0.4, -s * (0.3 + i * 0.55), 2.6, 0);
    for (const y of [1, 2.6, 4.2]) bx(d, iron, 2.8, 0.2, 0.45, -s * 1.4, y, 0);
    doors.push(d);
  }
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, doors, M };
}
export function buildBoulder(size) {
  const M = new MatSet(), g = new THREE.Group();
  gm(g, GEO.rock, M.get('#8b8a84'), size * 1.2, size, size * 1.1, 0, size * 0.45, 0, 0.3, 0.6, 0);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, M };
}
export function buildCollectible() {
  const M = new MatSet(), g = new THREE.Group();
  gm(g, GEO.rock, M.get('#8a8b86'), 0.5, 0.9, 0.35, 0, 0.4, 0);
  const gl = M.get('#ffe08a', '#ffb52a');
  bx(g, gl, 0.05, 0.3, 0.02, 0, 0.5, 0.17); bx(g, gl, 0.05, 0.16, 0.02, 0.05, 0.58, 0.17, 0, 0, 0.8);
  const orb = gm(g, GEO.ico, M.get('#fff1b0', '#ffc84a'), 0.18, 0.18, 0.18, 0, 1.3, 0);
  g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  return { g, orb, M };
}
export function buildTable() {
  const b = new Batch();
  b.box(4, 0.15, 1.2, 0, 0.85, 0, '#7a5532');
  for (const sx of [-1.7, 1.7]) for (const sz of [-0.45, 0.45]) b.box(0.15, 0.85, 0.15, sx, 0.42, sz, '#5a3d26');
  for (let i = 0; i < 5; i++) { b.geo('cyl6', 0.22, 0.3, 0.22, -1.6 + i * 0.8, 1.07, 0.2, '#c9a046'); b.geo('sph', 0.4, 0.25, 0.3, -1.2 + i * 0.7, 1.0, -0.25, ['#b8632a', '#d7a23a', '#8a3b2e'][i % 3]); }
  const g = new THREE.Group(); g.add(b.mesh()); return g;
}

// Vorgefertigte Figuren
export function hairColor(name) { return { blond: '#e2c26a', rot: '#b5532a', braun: '#6b4428', schwarz: '#26201c', weiss: '#e8e3da' }[name] || name; }

export const HERO_STAGE = {
  1: { age: 6, hMin: 1.1, hMax: 1.26, wMin: 0.9, wMax: 0.96, headRatio: 0.19, gear: { tunic: '#6f9fc7', pants: '#6b5a45', boots: '#5a3d26', hairStyle: 'pigtails', weapon: 'woodsword' } },
  2: { age: 12, hMin: 1.45, hMax: 1.6, wMin: 0.98, wMax: 1.06, headRatio: 0.16, gear: { tunic: '#4f7f4a', pants: '#5a4a38', boots: '#3d2b1d', hairStyle: 'braids', weapon: 'axe', fur: '#8a6a4a' } },
  3: { age: 16, hMin: 1.68, hMax: 1.78, wMin: 1.1, wMax: 1.2, headRatio: 0.145, gear: { tunic: '#8a3b2e', pants: '#4a3a2c', boots: '#3d2b1d', hairStyle: 'braids', weapon: 'sword', armor: 'leather', shield: '#b8322a', shield2: '#efe6cf', bracers: '#5a3d26' } },
  4: { age: 20, hMin: 1.82, hMax: 1.9, wMin: 1.25, wMax: 1.36, headRatio: 0.135, gear: { tunic: '#2d4f6b', pants: '#3a3a3a', boots: '#2b1f16', hairStyle: 'braids', weapon: 'bigaxe', armor: 'mail', helmet: 'steel', cloak: '#2d4f6b', shield: '#2c5d8a', shield2: '#e8d8b0', bracers: '#4a3a2c' } },
  5: { age: 25, hMin: 1.92, hMax: 2.0, wMin: 1.4, wMax: 1.52, headRatio: 0.13, gear: { tunic: '#2d4f6b', pants: '#3a3a3a', boots: '#2b1f16', hairStyle: 'braids', weapon: 'runeaxe', armor: 'mail', cloak: '#6b5a4a', fur: '#e2d6c2', warpaint: true, shield: '#1f3550', shield2: '#c9a046', bracers: '#3a2a1c' } },
};
export function buildHero(chapter, look) {
  const st = HERO_STAGE[chapter];
  return new Humanoid({ female: true, skin: look.skin || '#eac0a0', hair: hairColor(look.hair || 'blond'), headRatio: st.headRatio, width: st.wMin, ...st.gear });
}
