// Prozedurale Low-Poly-Figuren: Menschen und Tiere mit Gelenken und echten
// Bewegungsabläufen (Gehen, Laufen, Kampfstand, Schläge, Rolle, Fallen),
// dazu Waffen und Requisiten. Alles wird im Spiel erzeugt, keine Dateien.
import * as THREE from 'three';
import { GEO, Batch, TM } from './world.js';
import { clamp, lerp, ease, angDiff } from './util.js';

const BOX = new THREE.BoxGeometry(1, 1, 1);

// ---------- Formen ----------
// Gefaste Kiste: Einheitswürfel mit abgeschrägten Kanten (weicher als ein
// Quader, bleibt aber Low-Poly). r: Fase, tx/tz: unten schmaler (negativ = breiter)
const CHAMFERS = new Map();
export function chamfer(r = 0.2, tx = 0, tz = 0) {
  const key = r + '|' + tx + '|' + tz;
  let g = CHAMFERS.get(key);
  if (g) return g;
  g = new THREE.BoxGeometry(1, 1, 1, 3, 3, 3);
  const p = g.attributes.position, v = new THREE.Vector3(), q = new THREE.Vector3(), m = 0.5 - r;
  const rm = (a) => (Math.abs(a) < 0.4 ? (a * m) / (1 / 6) : a);
  for (let i = 0; i < p.count; i++) {
    v.set(rm(p.getX(i)), rm(p.getY(i)), rm(p.getZ(i)));
    q.set(clamp(v.x, -m, m), clamp(v.y, -m, m), clamp(v.z, -m, m));
    v.sub(q); const l = v.length(); if (l > 1e-6) v.multiplyScalar(r / l); v.add(q);
    const k = 0.5 - v.y;
    p.setXYZ(i, v.x * (1 - tx * k), v.y, v.z * (1 - tz * k));
  }
  g.computeVertexNormals();
  CHAMFERS.set(key, g);
  return g;
}
// Glied: oben etwas dicker, unten schmaler, runde Enden (Drehkörper)
const LIMB = (() => {
  const pts = [[0.001, -0.5], [0.26, -0.47], [0.4, -0.38], [0.44, -0.15], [0.48, 0.2], [0.5, 0.33], [0.42, 0.45], [0.22, 0.5], [0.001, 0.5]];
  const g = new THREE.LatheGeometry(pts.map(([x, y]) => new THREE.Vector2(x, y)), 7);
  g.computeVertexNormals();
  return g;
})();

class MatSet {
  constructor() { this.m = new Map(); this.all = []; this.geos = []; this.vcm = null; }
  get(color, emissive) {
    const k = color + (emissive || '');
    let m = this.m.get(k);
    if (!m) {
      m = new THREE.MeshLambertMaterial({ color, flatShading: true });
      if (emissive) { m.emissive.set(emissive); m.userData.baseEm = new THREE.Color(emissive); m.emissiveIntensity = 1; m.userData.glow = true; }
      else m.userData.baseEm = new THREE.Color(0, 0, 0);
      this.m.set(k, m); this.all.push(m);
    }
    return m;
  }
  // ein Material mit Vertex-Farben für alle zusammengefassten Teile
  vc() {
    if (!this.vcm) {
      this.vcm = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
      this.vcm.userData.baseEm = new THREE.Color(0, 0, 0);
      this.all.push(this.vcm);
    }
    return this.vcm;
  }
  // nach dem Zusammenfassen nur noch Materialien aufblitzen lassen, die etwas zeichnen
  prune(root) {
    const used = new Set(); root.traverse((o) => { if (o.isMesh) used.add(o.material); });
    this.live = this.all.filter((m) => used.has(m));
  }
  flash(c, k) {
    if (k === this.lastK && (k === 0 || c === this.lastC)) return;
    this.lastK = k; this.lastC = c;
    for (const m of this.live || this.all) m.emissive.copy(m.userData.baseEm).lerp(c, k);
  }
  dispose() { for (const m of this.all) m.dispose(); for (const g of this.geos) g.dispose(); }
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
const rb = (parent, geo, mat, w, h, d, x, y, z, rx, ry, rz) => gm(parent, geo, mat, w, h, d, x, y, z, rx, ry, rz);
const grp = (parent, x = 0, y = 0, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };

// Fasst alle schlichten Teile eines Gelenks zu einem Netz zusammen (eine
// Zeichnung statt vieler). Leuchtende Teile bleiben eigene Netze.
const _bn = new THREE.Matrix3(), _bv = new THREE.Vector3(), _bc = new THREE.Color();
function bake(group, M) {
  const parts = group.children.filter((m) => m.isMesh && !m.material.userData.glow && !m.material.vertexColors);
  if (parts.length === 0) return null;
  const pos = [], nor = [], col = [];
  for (const m of parts) {
    m.updateMatrix();
    const geo = m.geometry.index ? (m.geometry.userData.ni ||= m.geometry.toNonIndexed()) : m.geometry;
    _bn.getNormalMatrix(m.matrix); _bc.copy(m.material.color);
    const pa = geo.attributes.position, na = geo.attributes.normal;
    for (let i = 0; i < pa.count; i++) {
      _bv.fromBufferAttribute(pa, i).applyMatrix4(m.matrix); pos.push(_bv.x, _bv.y, _bv.z);
      _bv.fromBufferAttribute(na, i).applyMatrix3(_bn).normalize(); nor.push(_bv.x, _bv.y, _bv.z);
      col.push(_bc.r, _bc.g, _bc.b);
    }
    group.remove(m);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeBoundingSphere();
  M.geos.push(g);
  const mesh = new THREE.Mesh(g, M.vc()); mesh.castShadow = true;
  group.add(mesh);
  return mesh;
}
function bakeAll(root, M) {
  const groups = [];
  root.traverse((o) => { if (!o.isMesh) groups.push(o); });
  for (const g of groups) { const b = bake(g, M); if (b) g.userData.baked = b; }
  M.prune(root);
}

// ---------- Waffen ----------
// userData: reach (Reichweite), len (Länge), trail ([unten, oben] als Anteil der Länge)
export function buildWeapon(type, M, parent) {
  const g = grp(parent);
  const wood = M.get('#7a5532'), dwood = M.get('#4a3020'), steel = M.get('#c9ccd1'), dsteel = M.get('#8d9096');
  const u = g.userData;
  u.trail = [0.45, 1.06];
  if (type === 'woodsword') {
    bx(g, dwood, 0.03, 0.1, 0.03, 0, 0.02, 0); bx(g, wood, 0.12, 0.025, 0.04, 0, 0.08, 0);
    bx(g, M.get('#b08a5a'), 0.05, 0.38, 0.018, 0, 0.28, 0); bx(g, M.get('#b08a5a'), 0.03, 0.04, 0.018, 0, 0.48, 0, 0, 0, 0.785);
    u.reach = 0.5; u.len = 0.5;
  } else if (type === 'axe') {
    bx(g, wood, 0.028, 0.46, 0.028, 0, 0.18, 0);
    bx(g, steel, 0.02, 0.1, 0.09, 0, 0.36, 0.05); bx(g, steel, 0.02, 0.15, 0.03, 0, 0.36, 0.1);
    u.reach = 0.45; u.len = 0.42; u.trail = [0.6, 1.05];
  } else if (type === 'sword') {
    bx(g, M.get('#3a2a1c'), 0.032, 0.11, 0.032, 0, 0.02, 0); bx(g, dsteel, 0.16, 0.03, 0.045, 0, 0.09, 0);
    bx(g, steel, 0.055, 0.5, 0.016, 0, 0.36, 0); bx(g, steel, 0.035, 0.05, 0.016, 0, 0.63, 0, 0, 0, 0.785);
    bx(g, M.get('#c9a046'), 0.05, 0.04, 0.05, 0, -0.04, 0);
    u.reach = 0.62; u.len = 0.66;
  } else if (type === 'bigaxe' || type === 'runeaxe') {
    bx(g, wood, 0.034, 0.7, 0.034, 0, 0.26, 0);
    const blade = type === 'runeaxe' ? M.get('#cfe8ff', '#3a8cff') : steel;
    bx(g, dsteel, 0.03, 0.08, 0.06, 0, 0.56, 0);
    bx(g, blade, 0.024, 0.13, 0.12, 0, 0.55, 0.08); bx(g, blade, 0.024, 0.24, 0.04, 0, 0.55, 0.15);
    if (type === 'runeaxe') bx(g, M.get('#9fd4ff', '#2f7dff'), 0.04, 0.02, 0.1, 0, 0.6, 0.06);
    u.reach = 0.72; u.len = 0.62; u.trail = [0.7, 1.08];
  } else if (type === 'club') {
    gm(g, GEO.cyl6, M.get('#5a4028'), 0.07, 0.55, 0.07, 0, 0.27, 0); gm(g, GEO.cyl6, M.get('#5a4028'), 0.12, 0.3, 0.12, 0, 0.6, 0);
    for (let i = 0; i < 5; i++) bx(g, M.get('#888'), 0.03, 0.03, 0.06, Math.cos(i) * 0.06, 0.6 + (i % 3) * 0.06, Math.sin(i) * 0.06);
    u.reach = 0.75; u.len = 0.75; u.trail = [0.55, 1.0];
  } else if (type === 'rustsword') {
    bx(g, M.get('#2b2b2b'), 0.03, 0.1, 0.03, 0, 0.02, 0); bx(g, M.get('#5a4a3a'), 0.14, 0.03, 0.04, 0, 0.09, 0);
    bx(g, M.get('#8a7660'), 0.05, 0.46, 0.016, 0, 0.34, 0);
    u.reach = 0.58; u.len = 0.57;
  } else if (type === 'spear') {
    bx(g, wood, 0.025, 1.0, 0.025, 0, 0.3, 0); gm(g, GEO.cone4, steel, 0.05, 0.14, 0.02, 0, 0.86, 0);
    u.reach = 0.85; u.len = 0.93; u.trail = [0.75, 1.0];
  } else if (type === 'staff') {
    bx(g, dwood, 0.03, 0.9, 0.03, 0, 0.3, 0); gm(g, GEO.ico, M.get('#9fd4ff', '#2f6dff'), 0.07, 0.07, 0.07, 0, 0.77, 0);
    u.reach = 0.4; u.len = 0.8;
  } else { u.reach = 0.3; u.len = 0; }
  return g;
}

// ---------- Mensch ----------
// Posen-Kanäle (Winkel in Bogenmaß, Figur schaut nach +z, rechts ist -x):
//  py/pz   Becken hoch/vor (Einheiten der Körpergröße)   prx/pry/prz  ganzer Körper kippen, Becken drehen, Becken neigen
//  sx/sy/sz  Oberkörper vor (+), nach links drehen (+), seitlich
//  hx/hy   Kopf nicken (+ = runter), nach links drehen (+)
//  arx/ary/arz/er/wr  rechter Arm: vor/hoch (−), drehen, abspreizen (− = nach außen), Ellbogen (− = beugen), Waffe kippen (+ = runter)
//  alx/aly/alz/el     linker Arm: wie rechts, abspreizen (+ = nach außen)
//  llx/llz/kl/fl, lrx/lrz/kr/fr  Beine: Hüfte (− = nach vorn), abspreizen, Knie (+ = beugen), Zehen (+ = runter)
const CH = ['py', 'pz', 'prx', 'pry', 'prz', 'sx', 'sy', 'sz', 'hx', 'hy', 'arx', 'ary', 'arz', 'er', 'wr', 'alx', 'aly', 'alz', 'el', 'llx', 'llz', 'kl', 'fl', 'lrx', 'lrz', 'kr', 'fr'];
const LEGCH = new Set(['py', 'pz', 'prx', 'pry', 'prz', 'llx', 'llz', 'kl', 'fl', 'lrx', 'lrz', 'kr', 'fr']);
const REST = { py: 0, pz: 0, prx: 0, pry: 0, prz: 0, sx: 0, sy: 0, sz: 0, hx: 0, hy: 0, arx: 0, ary: 0, arz: -0.1, er: -0.2, wr: 0, alx: 0, aly: 0, alz: 0.1, el: -0.2, llx: 0, llz: 0.03, kl: 0.02, fl: 0, lrx: 0, lrz: -0.03, kr: 0.02, fr: 0 };
const ACT = {
  // Vorhand von rechts nach links
  light1: [
    [0, { sy: -0.75, pry: -0.2, arx: -2.1, arz: -0.75, er: -0.8, wr: -0.3, alx: -0.45, alz: 0.25, el: -0.7, llx: -0.25, lrx: 0.22, kl: 0.25, kr: 0.3 }],
    [0.35, { sy: -0.95, pry: -0.3, arx: -2.3, arz: -0.9, er: -1.0, wr: -0.45, alx: -0.5, alz: 0.25, el: -0.7, llx: -0.3, lrx: 0.25, kl: 0.3, kr: 0.35 }],
    [0.55, { sy: 0.7, pry: 0.3, sx: 0.15, arx: -1.0, arz: 0.55, er: -0.1, wr: 0.9, alx: -0.1, alz: 0.35, el: -0.9, pz: 0.05, llx: -0.5, lrx: 0.35, kl: 0.45, kr: 0.15 }],
    [0.75, { sy: 0.85, pry: 0.35, sx: 0.15, arx: -0.75, arz: 0.65, er: -0.2, wr: 0.9, alx: -0.1, alz: 0.35, el: -0.9, pz: 0.05, llx: -0.5, lrx: 0.35, kl: 0.45, kr: 0.15 }],
    [1, { sy: 0.15, arx: -0.45, arz: -0.05, er: -0.6, wr: 0.1, alx: -0.2, el: -0.5, llx: -0.15, lrx: 0.12, kl: 0.15, kr: 0.12 }],
  ],
  // Rückhand von links nach rechts
  light2: [
    [0, { sy: 0.75, pry: 0.2, arx: -1.6, arz: 0.85, er: -1.2, wr: -0.2, alx: -0.3, alz: 0.4, el: -0.6, lrx: -0.25, llx: 0.2, kr: 0.25, kl: 0.25 }],
    [0.35, { sy: 0.9, pry: 0.25, arx: -1.7, arz: 1.0, er: -1.35, wr: -0.3, alx: -0.3, alz: 0.45, el: -0.6, lrx: -0.3, llx: 0.22, kr: 0.3, kl: 0.3 }],
    [0.55, { sy: -0.8, pry: -0.3, sx: 0.12, arx: -1.35, arz: -0.9, er: -0.1, wr: 1.0, alx: 0.1, alz: 0.3, el: -0.5, pz: 0.05, lrx: -0.45, llx: 0.3, kr: 0.4, kl: 0.15 }],
    [0.75, { sy: -0.85, pry: -0.32, sx: 0.12, arx: -1.15, arz: -1.0, er: -0.2, wr: 1.0, alx: 0.1, alz: 0.3, el: -0.5, pz: 0.05, lrx: -0.45, llx: 0.3, kr: 0.4, kl: 0.15 }],
    [1, { sy: -0.1, arx: -0.45, arz: -0.2, er: -0.6, wr: 0.1, lrx: -0.12, llx: 0.1, kl: 0.12, kr: 0.12 }],
  ],
  // Hieb von oben (Abschluss der Kombo)
  light3: [
    [0, { sx: -0.2, arx: -2.8, arz: 0.1, er: -0.6, wr: -0.6, alx: -1.0, alz: 0.3, el: -0.8, llx: -0.2, lrx: 0.2, kl: 0.2, kr: 0.25, hx: -0.15 }],
    [0.35, { sx: -0.3, arx: -3.1, arz: 0.15, er: -0.9, wr: -0.8, alx: -1.1, alz: 0.3, el: -0.8, llx: -0.2, lrx: 0.22, kl: 0.15, kr: 0.2, hx: -0.2 }],
    [0.55, { sx: 0.4, arx: -0.6, arz: 0.15, er: -0.1, wr: 0.6, alx: -0.2, alz: 0.4, el: -0.4, pz: 0.12, llx: -0.75, kl: 0.85, lrx: 0.5, kr: 0.35, hx: 0.1 }],
    [0.75, { sx: 0.38, arx: -0.5, arz: 0.15, er: -0.15, wr: 0.6, alx: -0.2, alz: 0.4, el: -0.4, pz: 0.12, llx: -0.75, kl: 0.85, lrx: 0.5, kr: 0.35, hx: 0.1 }],
    [1, { sx: 0.05, arx: -0.45, er: -0.6, wr: 0.15, llx: -0.2, lrx: 0.15, kl: 0.2, kr: 0.15 }],
  ],
  // schwerer Schlag mit beiden Händen
  heavy: [
    [0, { sx: -0.1, sy: -0.2, arx: -2.5, arz: 0.3, alx: -2.5, alz: -0.3, er: -0.5, el: -0.5, wr: -0.5, llx: -0.2, lrx: 0.25, kl: 0.3, kr: 0.35 }],
    [0.45, { sx: -0.35, sy: -0.25, arx: -3.15, arz: 0.25, alx: -3.15, alz: -0.25, er: -0.55, el: -0.55, wr: -0.85, llx: -0.15, lrx: 0.2, kl: 0.1, kr: 0.15, hx: -0.2 }],
    [0.6, { sx: 0.6, sy: 0.05, arx: -0.45, arz: 0.25, alx: -0.45, alz: -0.25, er: -0.1, el: -0.1, wr: 0.8, pz: 0.2, llx: -0.85, kl: 1.0, lrx: 0.55, kr: 0.45, hx: 0.15 }],
    [0.82, { sx: 0.55, sy: 0.05, arx: -0.4, arz: 0.25, alx: -0.4, alz: -0.25, er: -0.15, el: -0.15, wr: 0.8, pz: 0.2, llx: -0.85, kl: 1.0, lrx: 0.55, kr: 0.45, hx: 0.15 }],
    [1, { sx: 0.1, arx: -0.45, alx: -0.3, er: -0.5, el: -0.4, wr: 0.15, llx: -0.25, lrx: 0.2, kl: 0.25, kr: 0.2 }],
  ],
  spin: [
    [0, { sy: -1.2, pry: -0.4, arx: -1.5, arz: -1.2, er: -0.1, alx: -0.5, alz: 0.6, llx: -0.2, lrx: 0.2, kl: 0.35, kr: 0.35 }],
    [0.4, { sy: -1.4, pry: -0.5, arx: -1.5, arz: -1.3, er: -0.1, alx: -0.5, alz: 0.6, llx: -0.2, lrx: 0.2, kl: 0.45, kr: 0.45 }],
    [0.7, { sy: 1.4, pry: 0.6, arx: -1.5, arz: -1.3, wr: 1.2, er: -0.1, alx: -0.4, alz: 0.7, llx: -0.2, lrx: 0.2, kl: 0.45, kr: 0.45 }],
    [1, {}],
  ],
  throw: [
    [0, { sy: -0.5, arx: -2.6, arz: -0.3, er: -0.6, wr: -0.4, alx: -1.3, alz: 0.1, el: -0.2, llx: -0.3, lrx: 0.25, kl: 0.2, kr: 0.3 }],
    [0.4, { sy: -0.8, sx: -0.15, arx: -3.0, arz: -0.35, er: -1.0, wr: -0.6, alx: -1.4, alz: 0.1, el: -0.1, llx: -0.3, lrx: 0.28, kl: 0.2, kr: 0.35 }],
    [0.55, { sy: 0.45, sx: 0.2, arx: -1.0, arz: 0.2, er: -0.1, wr: 0.8, alx: -0.3, alz: 0.3, el: -0.6, pz: 0.05, llx: -0.45, kl: 0.4, lrx: 0.3, kr: 0.1 }],
    [1, { sy: 0.1, arx: -0.4, er: -0.4, wr: 0.2, alx: -0.1, el: -0.3 }],
  ],
  // Bogen: links halten, rechts spannen
  shoot: [
    [0, { sy: -0.6, hy: 0.55, alx: -1.5, alz: 0.55, el: 0, arx: -1.45, arz: 0.35, er: -1.4, llx: -0.15, lrx: 0.15, llz: 0.12, lrz: -0.12 }],
    [0.8, { sy: -0.65, hy: 0.6, alx: -1.55, alz: 0.6, el: 0, arx: -1.45, arz: -0.25, er: -2.1, llx: -0.15, lrx: 0.15, llz: 0.12, lrz: -0.12 }],
    [0.9, { sy: -0.65, hy: 0.6, alx: -1.55, alz: 0.6, el: 0, arx: -1.2, arz: -0.65, er: -0.7, llx: -0.15, lrx: 0.15, llz: 0.12, lrz: -0.12 }],
    [1, { sy: -0.5, hy: 0.5, alx: -1.4, alz: 0.5, el: 0, arx: -0.6, arz: -0.3, er: -0.7, llz: 0.1, lrz: -0.1 }],
  ],
  cheer: [
    [0, {}],
    [0.25, { arx: -2.9, arz: -0.4, alx: -2.9, alz: 0.4, er: -0.2, el: -0.2, hx: -0.3, py: 0.02, kl: 0.25, kr: 0.25 }],
    [0.5, { arx: -3.0, arz: -0.5, alx: -3.0, alz: 0.5, er: -0.1, el: -0.1, hx: -0.35, py: 0.05 }],
    [0.75, { arx: -2.9, arz: -0.4, alx: -2.9, alz: 0.4, er: -0.2, el: -0.2, hx: -0.3, py: 0.01, kl: 0.3, kr: 0.3 }],
    [1, {}],
  ],
  lift: [
    [0, { sx: 0.55, llx: -1.0, lrx: -1.0, kl: 1.6, kr: 1.6, arx: -0.6, alx: -0.6, arz: 0.25, alz: -0.25, er: -0.2, el: -0.2, hx: -0.3 }],
    [0.5, { sx: 0.35, llx: -0.8, lrx: -0.8, kl: 1.3, kr: 1.3, arx: -1.3, alx: -1.3, arz: 0.3, alz: -0.3, er: -1.5, el: -1.5, hx: -0.2 }],
    [0.8, { sx: -0.1, arx: -3.0, alx: -3.0, arz: 0.35, alz: -0.35, er: -0.2, el: -0.2, llz: 0.1, lrz: -0.1, hx: -0.25 }],
    [1, { sx: -0.1, arx: -3.0, alx: -3.0, arz: 0.35, alz: -0.35, er: -0.2, el: -0.2, llz: 0.1, lrz: -0.1, hx: -0.25 }],
  ],
  talk: [[0, {}], [0.3, { arx: -0.6, arz: 0.1, er: -1.1, hy: 0.1 }], [0.6, { arx: -0.5, arz: 0.2, er: -1.3, hy: -0.1 }], [1, {}]],
  leap: [
    [0, { sx: 0.2, llx: -0.6, lrx: -0.6, kl: 1.1, kr: 1.1, arx: -2.6, alx: -2.6, arz: 0.2, alz: -0.2, er: -0.4, el: -0.4 }],
    [0.5, { sx: -0.3, llx: -0.3, lrx: 0.2, kl: 0.9, kr: 0.6, arx: -3.2, alx: -3.2, arz: 0.2, alz: -0.2, er: -0.5, el: -0.5 }],
    [0.75, { sx: 0.6, arx: -0.5, alx: -0.5, er: -0.1, el: -0.1, wr: 0.8, llx: -0.9, kl: 1.1, lrx: 0.5, kr: 0.5 }],
    [1, {}],
  ],
};
// Welche Kanäle eine Bewegung steuert (alle anderen kommen vom Gehen/Stehen)
const ACTCH = Object.fromEntries(Object.entries(ACT).map(([n, keys]) => [n, [...new Set(keys.flatMap(([, v]) => Object.keys(v)))]]));
function sampleAct(name, t, out) {
  const keys = ACT[name];
  let i = 0; while (i < keys.length - 2 && t > keys[i + 1][0]) i++;
  const [t0, a] = keys[i], [t1, b] = keys[i + 1];
  const u = ease(clamp((t - t0) / (t1 - t0 || 1), 0, 1));
  for (const k of ACTCH[name]) out[k] = lerp(a[k] ?? REST[k], b[k] ?? REST[k], u);
  return out;
}
const expK = (dt, rate) => 1 - Math.exp(-dt * rate);

export class Humanoid {
  constructor(o) {
    this.o = Object.assign({ skin: '#e8b996', hair: '#d9b45a', hairStyle: 'short', tunic: '#7a6a55', pants: '#5a4a3a', boots: '#3d2b1d', belt: '#3a2a1c', headRatio: 0.135, width: 1, weapon: null }, o);
    this.M = new MatSet();
    this.root = new THREE.Group();
    this.phase = 0; this.t = Math.random() * 10;
    this.P = { ...REST }; this.B = {}; this.T = {}; this.S = {};
    this.act = null; this.actAt = 0; this.actW = 0; this.combatW = 0;
    this.blinkT = 1 + Math.random() * 3; this.blinkD = 0;
    this.sec = { bx: 0.25, bvx: 0, bz: 0, bvz: 0, cx: 0.1, cvx: 0 };
    this.prev = null; this.accF = 0; this.turn = 0; this.lookY = 0; this.lookX = 0;
    this.deathSide = Math.random() < 0.5 ? -1 : 1;
    this.stepped = false;
    this.build();
    bakeAll(this.root, this.M);
    this.setBuild(this.o.width);
  }
  build() {
    const o = this.o, M = this.M;
    const hr = o.headRatio, torsoH = 0.3 - (hr - 0.135) * 0.3, legH = 1 - hr - 0.02 - torsoH - 0.03;
    this.dim = { hr, torsoH, legH, thigh: legH * 0.5, shin: legH * 0.5, upper: 0.17 - (hr - 0.135) * 0.25, lower: 0.155 - (hr - 0.135) * 0.25 };
    const D = this.dim;
    const skin = M.get(o.skin), tunic = M.get(o.tunic), pants = M.get(o.pants), boots = M.get(o.boots), hair = M.get(o.hair);
    const tone = (c, k) => M.get(shade(c, k));
    const mail = o.armor === 'mail';
    const CB = chamfer(0.22), CBs = chamfer(0.32), CBt = chamfer(0.2, 0.16, 0.1), CBh = chamfer(0.24, 0.14, 0.06), CBhem = chamfer(0.16, -0.2, -0.12);
    const trim = M.get(o.trim || shade(o.tunic, 0.16));
    this.body = grp(this.root, 0, 0.5, 0);
    const inner = grp(this.body, 0, -0.5, 0);
    this.hips = grp(inner, 0, D.legH, 0);
    this.hipsG = grp(this.hips);
    rb(this.hipsG, CB, mail ? M.get('#8f939a') : pants, 0.2, 0.09, 0.13, 0, 0.01, 0);
    // Saum der Tunika (oder Kettenhemd) über den Hüften
    rb(this.hipsG, CBhem, mail ? M.get('#80848b') : tunic, 0.226, mail ? 0.14 : 0.1, 0.148, 0, mail ? -0.05 : -0.035, 0);
    if (!mail) rb(this.hipsG, CBs, trim, 0.25, 0.016, 0.168, 0, -0.082, 0);
    // Beine: Hüfte, Knie, Knöchel
    this.legs = [];
    for (const s of [-1, 1]) {
      const L = grp(this.hips, s * 0.055, 0, 0);
      const tg = grp(L);
      rb(tg, LIMB, pants, 0.094, D.thigh * 1.1, 0.1, 0, -D.thigh / 2, 0);
      const K = grp(L, 0, -D.thigh, 0);
      const sg = grp(K);
      rb(sg, LIMB, pants, 0.08, D.shin * 0.66, 0.086, 0, -D.shin * 0.3, 0);
      for (let i = 0; i < 3; i++) rb(sg, CBs, tone(o.pants, 0.12), 0.086, 0.014, 0.092, 0, -D.shin * (0.1 + i * 0.12), 0, 0.22 * (i % 2 ? 1 : -1), 0, 0);
      rb(sg, CB, boots, 0.088, D.shin * 0.46, 0.098, 0, -D.shin * 0.76, 0.004);
      rb(sg, CBs, o.fur ? M.get(o.fur) : tone(o.boots, 0.08), 0.1, 0.03, 0.11, 0, -D.shin * 0.53, 0.004);
      const F = grp(K, 0, -D.shin + 0.02, 0);
      rb(F, chamfer(0.3), boots, 0.084, 0.042, 0.15, 0, -0.004, 0.032);
      this.legs.push({ L, K, F, g: [tg, sg, F] });
    }
    // Rumpf
    this.spine = grp(this.hips, 0, 0.03, 0);
    const T = (this.torsoG = grp(this.spine));
    rb(T, CBt, tunic, 0.25, D.torsoH, 0.14, 0, D.torsoH / 2, 0);
    if (o.female && hr < 0.16) rb(T, CBs, tunic, 0.19, 0.072, 0.056, 0, D.torsoH * 0.67, 0.067);
    if (!mail && !o.apron) { rb(T, CBs, trim, 0.13, 0.02, 0.15, 0, D.torsoH - 0.012, 0.004); rb(T, CBs, trim, 0.03, D.torsoH * 0.35, 0.01, 0, D.torsoH * 0.8, 0.071); }
    rb(T, CB, M.get(o.belt), 0.258, 0.036, 0.148, 0, 0.02, 0);
    rb(T, CBs, M.get('#c9a046'), 0.04, 0.03, 0.02, 0, 0.02, 0.077);
    if (o.armor === 'leather') {
      rb(T, chamfer(0.2, 0.12, 0.08), M.get('#6a4a2c'), 0.268, D.torsoH * 0.74, 0.152, 0, D.torsoH * 0.5, 0);
      rb(T, CBs, M.get('#3e2a18'), 0.04, D.torsoH * 0.82, 0.158, 0.06, D.torsoH * 0.5, 0, 0, 0, 0.5);
    }
    if (mail) {
      rb(T, chamfer(0.2, 0.12, 0.08), M.get('#8f939a'), 0.272, D.torsoH * 0.96, 0.156, 0, D.torsoH * 0.5, 0);
      rb(T, CBs, M.get('#6f737a'), 0.18, 0.03, 0.16, 0, D.torsoH * 0.92, 0);
    }
    if (o.apron) rb(T, CBs, M.get(o.apron), 0.2, D.torsoH * 0.9, 0.02, 0, D.torsoH * 0.45, 0.076);
    if (o.fur) for (const s of [-1, 1]) rb(T, CBs, M.get(o.fur), 0.13, 0.075, 0.175, s * 0.1, D.torsoH - 0.01, 0, 0, 0, s * 0.25);
    if (o.cloak) {
      this.cloakP = grp(this.spine, 0, D.torsoH - 0.01, -0.076);
      const cl = D.torsoH + D.legH * 0.42;
      rb(this.cloakP, chamfer(0.08, -0.3, 0), M.get(o.cloak), 0.22, cl, 0.018, 0, -cl / 2, -0.01);
      if (o.fur) rb(this.cloakP, CBs, M.get(o.fur), 0.3, 0.055, 0.07, 0, 0, 0.02);
      for (const s of [-1, 1]) rb(this.cloakP, CBs, M.get('#c9a046'), 0.034, 0.034, 0.02, s * 0.085, -0.02, 0.14);
    }
    // Kopf
    this.neck = grp(this.spine, 0, D.torsoH, 0);
    rb(this.neck, LIMB, skin, 0.062, 0.055, 0.062, 0, 0.012, 0);
    this.head = grp(this.neck, 0, 0.025, 0);
    const hw = hr * 0.8, hd = hr * 0.88;
    rb(this.head, o.female ? chamfer(0.36, 0.2, 0.08) : CBh, skin, hw, hr, hd, 0, hr / 2, 0);
    for (const s of [-1, 1]) rb(this.head, CBs, skin, 0.014, hr * 0.2, hr * 0.13, s * hw * 0.5, hr * 0.48, -0.004);
    this.eyes = grp(this.head, 0, hr * 0.5, hd / 2 + 0.002);
    for (const s of [-1, 1]) {
      if (!o.glowEyes) rb(this.eyes, CBs, M.get('#f4efe6'), hw * 0.19, hr * 0.085, 0.006, s * hw * 0.22, 0, -0.001);
      rb(this.eyes, CBs, o.glowEyes ? M.get('#9ff3ff', '#4fe0ff') : M.get(o.eyes || '#3a2a1e'), hw * 0.095, hr * 0.088, 0.008, s * hw * 0.2, 0, 0.0015);
      if (!o.glowEyes) rb(this.eyes, BOX, M.get('#15110e'), hw * 0.04, hr * 0.045, 0.004, s * hw * 0.2, 0, 0.006);
      rb(this.head, CBs, M.get(o.beard ? o.beardColor || o.hair : shade(o.hair, o.female ? -0.04 : -0.12)), hw * (o.female ? 0.22 : 0.25), hr * (o.female ? 0.024 : 0.036), 0.012, s * hw * 0.22, hr * (o.female ? 0.64 : 0.63), hd / 2 + 0.004, 0, 0, s * (o.female ? -0.08 : 0.1));
    }
    rb(this.head, CBs, tone(o.skin, -0.06), hw * 0.15, hr * 0.17, 0.036, 0, hr * 0.38, hd / 2 + 0.01);
    if (!o.beard && !o.female) rb(this.head, CBs, M.get('#a8655a'), hw * 0.28, hr * 0.036, 0.01, 0, hr * 0.2, hd / 2 + 0.002);
    if (o.female) {
      // Wangen und Kinn nach vorn: sonst liegt die untere Gesichtshälfte im Schatten und wirkt wie ein Bart
      rb(this.head, CBs, skin, hw * 0.66, hr * 0.34, 0.03, 0, hr * 0.25, hd / 2 - 0.015);
      // volle Lippen, leichtes Lächeln
      const lip = M.get(mixHex(o.skin, '#c2545e', 0.42));
      rb(this.head, CBs, lip, hw * 0.24, hr * 0.026, 0.012, 0, hr * 0.215, hd / 2 + 0.003);
      rb(this.head, CBs, lip, hw * 0.2, hr * 0.034, 0.013, 0, hr * 0.183, hd / 2 + 0.004);
      for (const s of [-1, 1]) rb(this.head, CBs, lip, hw * 0.05, hr * 0.02, 0.011, s * hw * 0.125, hr * 0.225, hd / 2 + 0.003, 0, 0, s * 0.5);
    }
    if (o.freckles) {
      // Sommersprossen auf Wangen und Nase
      const fr = M.get(mixHex(o.skin, '#9a5a36', 0.32));
      const dots = [[-0.32, 0.4], [-0.25, 0.35], [-0.2, 0.43], [-0.36, 0.33], [-0.27, 0.45], [0.32, 0.4], [0.25, 0.35], [0.2, 0.43], [0.36, 0.33], [0.27, 0.45], [-0.06, 0.46], [0.06, 0.47], [0, 0.42]];
      for (const [x, y] of dots) rb(this.head, BOX, fr, hw * 0.024, hw * 0.024, 0.004, x * hw, y * hr, hd / 2 + (Math.abs(x) < 0.1 ? 0.02 : 0.0035));
    }
    if (o.female && !o.warpaint) for (const s of [-1, 1]) rb(this.head, CBs, M.get(mixHex(o.skin, '#e07a6a', 0.2)), hw * 0.13, hr * 0.08, 0.006, s * hw * 0.34, hr * 0.35, hd / 2 + 0.001);
    if (o.warpaint) rb(this.head, CB, M.get('#2a5fa8'), hw * 1.02, hr * 0.1, hd * 1.02, 0, hr * 0.52, 0.002);
    if (o.eyepatch) { bx(this.head, M.get('#1b1b1b'), hw * 0.26, hr * 0.17, 0.014, hw * 0.22, hr * 0.52, hd / 2 + 0.008); bx(this.head, M.get('#1b1b1b'), hw * 1.03, 0.008, hd * 1.03, 0, hr * 0.6, 0, 0, 0, 0.35); }
    // Haare
    const hs = o.hairStyle;
    if (hs !== 'bald') {
      rb(this.head, chamfer(0.3), hair, hw * 1.1, hr * 0.3, hd * 1.1, 0, hr * 0.9, -hd * 0.01);
      rb(this.head, CB, hair, hw * 1.08, hr * 0.72, hd * 0.34, 0, hr * 0.6, -hd * 0.4);
      for (const s of [-1, 1]) rb(this.head, CB, hair, hw * 0.14, hr * 0.52, hd * 0.72, s * hw * 0.52, hr * 0.68, -hd * 0.1);
      if (o.female || hs === 'long') rb(this.head, CBs, hair, hw * 0.56, hr * 0.13, hd * 0.14, hw * 0.16, hr * 0.8, hd * 0.47, 0, 0, -0.22);
    }
    this.braids = [];
    if (hs === 'braids' || hs === 'pigtails') {
      const n = hs === 'braids' ? 5 : 3, seg = hs === 'braids' ? hr * 0.32 : hr * 0.24;
      for (const s of [-1, 1]) {
        const B = grp(this.head, s * hw * 0.42, hr * 0.48, -hd * 0.36);
        let p = B; const segs = [];
        for (let i = 0; i < n; i++) {
          const q = grp(p, 0, i === 0 ? 0 : -seg, 0);
          rb(q, LIMB, hair, hr * 0.2 - i * 0.006, seg * 1.15, hr * 0.2 - i * 0.006, 0, -seg / 2, 0);
          p = q; segs.push(q);
        }
        rb(p, CBs, M.get('#7a3b2a'), hr * 0.16, hr * 0.07, hr * 0.16, 0, -seg, 0);
        B.userData.side = s; B.userData.segs = segs;
        this.braids.push(B);
      }
    }
    if (hs === 'long') rb(this.head, chamfer(0.15, -0.15, 0), hair, hw * 1.05, hr * 1.4, hd * 0.26, 0, hr * 0.15, -hd * 0.45);
    if (hs === 'locken') {
      // Locken: viele kleine Knäuel in zwei Tönen, hängende Strähnen federn wie Zöpfe
      const Lg = o.hairLen ?? 1, hi = M.get(shade(o.hair, 0.09)), lo = hair, dk = M.get(shade(o.hair, -0.06));
      const C = (g, i, x, y, z, k = 1) => gm(g, GEO.ico, i % 3 === 0 ? hi : i % 3 === 1 ? lo : dk, hr * 0.3 * k, hr * 0.3 * k, hr * 0.3 * k, x, y, z, i * 0.7, i * 1.3, 0);
      if (!o.helmet) {
        for (let i = 0; i < 16; i++) {
          const a = (i / 16) * Math.PI * 2, x = Math.sin(a) * hw * 0.5, z = Math.cos(a) * hd * 0.48;
          if (z > hd * 0.25 && Math.abs(x) < hw * 0.32) { C(this.head, i, x * 0.8, hr * 1.02, z * 0.75, 0.85); continue; }
          C(this.head, i, x, hr * (0.9 + (i % 3) * 0.04), z, 1.05);
        }
        for (let i = 0; i < 5; i++) C(this.head, i + 2, (i - 2) * hw * 0.2, hr * 1.06, (i % 2 ? -0.1 : 0.05) * hd, 1);
      }
      // Strähnen: links, hinten links, Mitte, hinten rechts, rechts
      const STR = [[-0.6, 0.16, -1, 0.95], [-0.36, -0.36, -0.5, 1], [0, -0.45, 0, 1.05], [0.36, -0.36, 0.5, 1], [0.6, 0.16, 1, 0.95]];
      for (const [px, pz, side, len] of STR) {
        const B = grp(this.head, px * hw, hr * 0.78, pz * hd);
        let p = B; const segs = [];
        const n = Lg > 0.8 ? 4 : 3, seg = hr * 0.5 * Lg * len;
        for (let i = 0; i < n; i++) {
          const q = grp(p, 0, i === 0 ? 0 : -seg, 0);
          const k = 1 + i * 0.07 - (i === n - 1 ? 0.15 : 0);
          C(q, i * 3 + 1, -hw * 0.09, -seg * 0.35, 0, k); C(q, i * 3 + 2, hw * 0.09, -seg * 0.6, side * 0.01, k);
          C(q, i * 3, 0, -seg * 0.9, -hd * 0.05, k * 0.95);
          p = q; segs.push(q);
        }
        B.userData.side = side * 0.6; B.userData.segs = segs; B.userData.rx0 = pz > 0 ? -0.42 : 0;
        this.braids.push(B);
      }
    }
    if (hs === 'bun') gm(this.head, GEO.sph, hair, hr * 0.4, hr * 0.4, hr * 0.4, 0, hr * 0.95, -hd * 0.45);
    if (o.beard) {
      const bm = M.get(o.beardColor || o.hair);
      rb(this.head, CB, bm, hw * 0.92, hr * 0.4, hd * 0.26, 0, hr * 0.18, hd * 0.42);
      rb(this.head, chamfer(0.25, 0.3, 0), bm, hw * 0.62, hr * (o.longBeard ? 0.9 : 0.36), hd * 0.23, 0, hr * (o.longBeard ? -0.15 : 0.02), hd * 0.45);
      rb(this.head, CBs, bm, hw * 0.52, hr * 0.08, 0.02, 0, hr * 0.32, hd / 2 + 0.01);
    }
    if (o.helmet) {
      const hm = M.get(o.helmet === 'rust' ? '#7d6a55' : '#9aa0a8');
      gm(this.head, GEO.sph, hm, hw * 1.2, hr * 0.85, hd * 1.2, 0, hr * 0.78, 0);
      rb(this.head, CBs, hm, hw * 1.2, hr * 0.1, hd * 1.2, 0, hr * 0.7, 0);
      bx(this.head, hm, hw * 0.1, hr * 0.38, 0.03, 0, hr * 0.5, hd / 2 + 0.02);
      if (o.helmet === 'raven') for (const s of [-1, 1]) bx(this.head, M.get('#151515'), 0.02, hr * 0.5, hr * 0.35, s * hw * 0.62, hr * 1.05, -hd * 0.1, 0.4, 0, s * 0.5);
      if (o.helmet === 'crown') for (let i = -2; i <= 2; i++) bx(this.head, M.get('#d9b44a'), 0.02, hr * 0.2, 0.02, i * hw * 0.2, hr * 1.12, hd * 0.5);
    }
    if (o.hood) gm(this.head, GEO.sph, M.get(o.hood), hw * 1.3, hr * 1.1, hd * 1.3, 0, hr * 0.68, -hd * 0.05);
    // Arme: Schulter, Ellbogen, Hand
    this.arms = [];
    for (const s of [-1, 1]) {
      const A = grp(this.spine, s * 0.15, D.torsoH - 0.035, 0);
      const sleeve = mail ? M.get('#8f939a') : tunic;
      const ug = grp(A);
      rb(ug, LIMB, sleeve, 0.072, D.upper * 1.14, 0.076, 0, -D.upper / 2 + 0.006, 0);
      const E = grp(A, 0, -D.upper, 0);
      const lg = grp(E);
      rb(lg, LIMB, o.bracers ? M.get(o.bracers) : skin, 0.062, D.lower * 1.08, 0.066, 0, -D.lower / 2, 0);
      if (!o.bracers && !mail) rb(lg, CBs, sleeve, 0.072, 0.03, 0.076, 0, -0.008, 0);
      const H = grp(E, 0, -D.lower, 0);
      rb(H, chamfer(0.34), skin, 0.056, 0.07, 0.066, 0, -0.028, 0.004);
      rb(H, CBs, skin, 0.022, 0.042, 0.024, -s * 0.026, -0.02, 0.026, 0, 0, -s * 0.4);
      this.arms.push({ A, E, H, g: [ug, lg, H] });
    }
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
      gm(sh, GEO.cyl8, c1, 0.42, 0.03, 0.42, 0, 0, 0, Math.PI / 2, 0, 0);
      for (let i = 0; i < 4; i++) bx(sh, c2, 0.04, 0.4, 0.034, 0, 0, 0.002, 0, 0, (i / 4) * Math.PI);
      gm(sh, GEO.cyl8, M.get('#6b5035'), 0.44, 0.022, 0.44, 0, 0, -0.004, Math.PI / 2, 0, 0);
      gm(sh, GEO.sph, M.get('#b0b4ba'), 0.08, 0.08, 0.06, 0, 0, 0.02);
      this.shieldMesh = sh;
    }
  }
  setBuild(w) {
    this.w = w;
    const W = w, L = Math.pow(w, 1.15);
    this.torsoG.scale.set(W, 1, Math.pow(W, 0.8));
    this.hipsG.scale.set(Math.pow(W, 0.95), 1, Math.pow(W, 0.8));
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? -1 : 1;
      this.legs[i].L.position.x = s * 0.055 * Math.pow(W, 0.9);
      for (const g of this.legs[i].g) g.userData.baked && g.userData.baked.scale.set(L, 1, L);
      this.arms[i].A.position.x = s * 0.15 * W;
      for (const g of this.arms[i].g) g.userData.baked && g.userData.baked.scale.set(L, 1, L);
    }
    if (this.neck.userData.baked) this.neck.userData.baked.scale.set(Math.pow(W, 0.7), 1, Math.pow(W, 0.7));
    if (this.cloakP) this.cloakP.scale.x = W;
    this.shieldScaleW = W;
  }
  setHeight(h) { this.root.scale.setScalar(h); this.h = h; }
  flash(color, k) { this.M.flash(color, k); }
  // Spitze und Mitte der Waffe in Weltkoordinaten (für die Schwungspur)
  weaponEdge(tip, base) {
    if (!this.weapon || !this.weapon.userData.len) return false;
    const u = this.weapon.userData;
    this.weapon.updateWorldMatrix(true, false);
    tip.set(0, u.len * u.trail[1], 0).applyMatrix4(this.weapon.matrixWorld);
    base.set(0, u.len * u.trail[0], 0).applyMatrix4(this.weapon.matrixWorld);
    return true;
  }
  // s: {speed, action, at, block, hurt, dead, roll, combat, look}
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const o = this.o, D = this.dim, h = this.h || 1.8;
    // Bewegung in der Welt messen (für Neigung, Zöpfe, Umhang)
    const rp = this.root.position, ry = this.root.rotation.y;
    if (!this.prev) this.prev = { x: rp.x, z: rp.z, yaw: ry, vx: 0, vz: 0 };
    const pv = this.prev, idt = 1 / Math.max(dt, 1e-3);
    let vx = (rp.x - pv.x) * idt, vz = (rp.z - pv.z) * idt;
    if (Math.hypot(vx, vz) > 40) vx = vz = 0; // versetzt, nicht gelaufen
    const fx = Math.sin(ry), fz = Math.cos(ry);
    const vF = vx * fx + vz * fz;
    const aF = ((vx - pv.vx) * fx + (vz - pv.vz) * fz) * idt;
    const turn = angDiff(pv.yaw, ry) * idt;
    pv.x = rp.x; pv.z = rp.z; pv.yaw = ry; pv.vx = vx; pv.vz = vz;
    this.accF = lerp(this.accF, clamp(aF, -40, 40), expK(dt, 8));
    this.turn = lerp(this.turn, clamp(turn, -8, 8), expK(dt, 8));
    // ---- Grundhaltung: Stehen, Gehen, Laufen ----
    const speed = s.dead ? 0 : s.speed || 0;
    const mv = clamp(speed / 2, 0, 1), run = clamp((speed - 2.5) / 4, 0, 1), idle = 1 - mv;
    const stepLen = h * (0.42 + 0.45 * run);
    const before = this.phase;
    this.phase += (dt * speed * Math.PI) / stepLen;
    this.stepped = speed > 0.8 && Math.floor(this.phase / Math.PI) !== Math.floor(before / Math.PI);
    const ph = this.phase, sw = Math.sin(ph), cw = Math.cos(ph);
    const B = this.B;
    for (const k of CH) B[k] = REST[k];
    const br = Math.sin(this.t * 1.9), ws = Math.sin(this.t * 0.45);
    B.sx += br * 0.012; B.arz -= br * 0.015; B.alz += br * 0.015; B.hx -= br * 0.008;
    B.prz += ws * 0.035 * idle; B.kl += Math.max(0, ws) * 0.1 * idle; B.kr += Math.max(0, -ws) * 0.1 * idle;
    B.hy += Math.sin(this.t * 0.31) * 0.12 * idle;
    const legA = (0.42 + 0.4 * run) * mv, kneeA = (0.55 + 0.95 * run) * mv;
    B.llx = -sw * legA; B.lrx = sw * legA;
    B.kl += Math.max(0, cw) * kneeA + 0.08 * mv; B.kr += Math.max(0, -cw) * kneeA + 0.08 * mv;
    B.fl += Math.max(0, -cw) * 0.35 * mv * (sw < 0 ? 1 : 0.3); B.fr += Math.max(0, cw) * 0.35 * mv * (sw > 0 ? 1 : 0.3);
    B.py += (Math.cos(2 * ph) * 0.5 - 0.5) * (0.008 + 0.018 * run) * mv;
    B.pry = -sw * 0.14 * mv; B.sy = sw * 0.24 * mv; B.prz += cw * 0.035 * mv;
    const armA = (0.45 + 0.45 * run) * mv;
    B.arx = -sw * armA; B.alx = sw * armA;
    B.er = -0.2 - (0.2 + 1.1 * run) * mv - Math.max(0, sw) * 0.3 * mv;
    B.el = -0.2 - (0.2 + 1.1 * run) * mv - Math.max(0, -sw) * 0.3 * mv;
    B.arz -= 0.08 * run; B.alz += 0.08 * run;
    B.sx += run * 0.22 + clamp(this.accF * 0.012, -0.12, 0.18); B.hx -= run * 0.14;
    B.prz += clamp(-this.turn * speed * 0.012, -0.22, 0.22);
    // Kampfstand
    this.combatW = lerp(this.combatW, s.combat ? 1 : 0, expK(dt, 5));
    const cwt = this.combatW;
    if (cwt > 0.01) {
      B.arx = lerp(B.arx, -0.7 + B.arx * 0.3, cwt); B.er = lerp(B.er, -1.15, cwt); B.wr = lerp(B.wr, -0.45, cwt); B.arz = lerp(B.arz, -0.22, cwt);
      if (this.shieldP) { B.alx = lerp(B.alx, -0.75, cwt); B.el = lerp(B.el, -0.95, cwt); B.alz = lerp(B.alz, 0.05, cwt); }
      else if (o.bow) { B.alx = lerp(B.alx, -0.5, cwt); B.el = lerp(B.el, -0.2, cwt); }
      else { B.alx = lerp(B.alx, -0.45 + B.alx * 0.3, cwt); B.el = lerp(B.el, -1.0, cwt); B.alz = lerp(B.alz, 0.25, cwt); }
      const st = cwt * idle;
      B.llx -= 0.22 * st; B.lrx += 0.2 * st; B.llz += 0.07 * st; B.lrz -= 0.07 * st; B.kl += 0.25 * st; B.kr += 0.32 * st;
      B.sy -= 0.28 * st; B.pry -= 0.12 * st; B.sx += 0.08 * st; B.hy += 0.25 * st;
    }
    // ---- Bewegung (Schlag, Wurf, Jubeln …) darüber legen ----
    if (s.action && ACT[s.action]) {
      this.act = s.action; this.actAt = s.at || 0;
      this.actW = Math.min(1, this.actW + dt / 0.06);
    } else this.actW = Math.max(0, this.actW - dt / 0.16);
    const T = this.T;
    for (const k of CH) T[k] = B[k];
    if (this.act && this.actW > 0) {
      const A = sampleAct(this.act, this.actAt, this.S), w = this.actW, lw = w * (1 - mv * 0.75);
      for (const k of ACTCH[this.act]) T[k] = lerp(B[k], A[k], LEGCH.has(k) ? lw : w);
    }
    if (s.block > 0) {
      const b = s.block;
      if (this.shieldP) { T.alx = lerp(T.alx, -1.25, b); T.alz = lerp(T.alz, -0.3, b); T.el = lerp(T.el, -1.0, b); }
      else { T.arx = lerp(T.arx, -1.35, b); T.arz = lerp(T.arz, 0.55, b); T.er = lerp(T.er, -1.1, b); T.wr = lerp(T.wr, 0.9, b); }
      T.kl += 0.15 * b * idle; T.kr += 0.2 * b * idle; T.sx += 0.06 * b;
    }
    // Kopf schaut zum Ziel (Gegner, Gesprächspartner)
    let ly = 0, lx = 0;
    if (s.look && !s.dead) {
      const dx = s.look.x - rp.x, dz = s.look.z - rp.z;
      const lxl = dx * Math.cos(ry) - dz * Math.sin(ry), lzl = dx * Math.sin(ry) + dz * Math.cos(ry);
      const yaw = Math.atan2(lxl, lzl);
      if (Math.abs(yaw) < 2) { ly = clamp(yaw, -1.1, 1.1); lx = clamp(-Math.atan2(s.look.y - (rp.y + h * 0.9), Math.max(0.6, Math.hypot(dx, dz))), -0.5, 0.4); }
    }
    this.lookY = lerp(this.lookY, ly, expK(dt, 6)); this.lookX = lerp(this.lookX, lx, expK(dt, 6));
    T.hy += this.lookY * 0.7; T.sy += this.lookY * 0.25; T.hx += this.lookX;
    // ---- glätten: keine harten Sprünge zwischen den Bewegungen ----
    const P = this.P, ks = expK(dt, 24);
    for (const k of CH) P[k] += (T[k] - P[k]) * ks;
    // ---- Sonderfälle direkt: Treffer, Rolle, Fallen ----
    const hu = s.hurt || 0;
    let sx = P.sx - 0.38 * hu, hx = P.hx - 0.3 * hu, arz = P.arz - 0.35 * hu, alz = P.alz + 0.35 * hu;
    let llx = P.llx, lrx = P.lrx, kl = P.kl, kr = P.kr, arx = P.arx, alx = P.alx, er = P.er, el = P.el, prx = P.prx;
    let bodyRx = 0, bodyRz = 0, extraY = 0;
    const roll = s.roll || 0;
    if (roll > 0) {
      const tw = clamp(Math.sin(roll * Math.PI) * 1.8, 0, 1);
      llx = lerp(llx, -1.5, tw); lrx = lerp(lrx, -1.4, tw); kl = lerp(kl, 2.1, tw); kr = lerp(kr, 2.0, tw);
      arx = lerp(arx, -0.9, tw); alx = lerp(alx, -0.9, tw); er = lerp(er, -1.9, tw); el = lerp(el, -1.9, tw);
      sx = lerp(sx, 0.6, tw); hx = lerp(hx, 0.6, tw);
      bodyRx = roll * Math.PI * 2; extraY = -Math.sin(roll * Math.PI) * 0.2;
    }
    const dead = s.dead || 0;
    let fall = 0;
    if (dead > 0) {
      const k1 = ease(clamp(dead / 0.35, 0, 1)); fall = ease(clamp((dead - 0.2) / 0.8, 0, 1));
      kl = lerp(kl, 1.2, k1 * (1 - fall)); kr = lerp(kr, 1.0, k1 * (1 - fall)); llx = lerp(llx, -0.5, k1 * (1 - fall)) * (1 - fall); lrx = lerp(lrx, -0.3, k1 * (1 - fall)) * (1 - fall);
      kl *= 1 - fall * 0.8; kr *= 1 - fall * 0.7;
      sx = lerp(sx, 0.35, k1 * (1 - fall)) * (1 - fall); hx = lerp(hx, -0.35, fall);
      arx = lerp(arx, -0.4, fall); alx = lerp(alx, -0.2, fall); arz = lerp(arz, -0.9, fall); alz = lerp(alz, 0.9, fall); er = lerp(er, -0.3, fall); el = lerp(el, -0.4, fall);
      bodyRx = (-Math.PI / 2) * fall; bodyRz = this.deathSide * 0.25 * fall;
    }
    // Füße auf dem Boden: Becken sinkt um das, was das längere Bein kürzer ist
    const ext = (a, b) => D.thigh * Math.cos(a) + D.shin * Math.cos(a + b);
    const drop = roll > 0 ? 0 : D.thigh + D.shin - Math.max(ext(llx + prx, kl), ext(lrx + prx, kr));
    // ---- anwenden ----
    const by = lerp(0.5 + P.py - drop * (1 - fall) + extraY, 0.08, fall);
    this.body.position.set(0, by, P.pz * (1 - fall));
    this.body.rotation.set(prx + bodyRx, 0, P.prz * (1 - fall) + bodyRz);
    this.hips.rotation.set(0, P.pry, 0);
    this.spine.rotation.set(sx, P.sy, P.sz);
    this.head.rotation.set(hx - sx * 0.45, P.hy - P.sy * 0.45 - P.pry * 0.5, 0);
    this.armR.A.rotation.set(arx, P.ary, arz); this.armR.E.rotation.x = er;
    this.armL.A.rotation.set(alx, P.aly, alz); this.armL.E.rotation.x = el;
    this.wrist.rotation.x = Math.PI / 2 + P.wr;
    const [Lr, Ll] = this.legs;
    Ll.L.rotation.set(llx, 0, P.llz); Ll.K.rotation.x = kl; Ll.F.rotation.x = -(llx + kl + prx) * (1 - fall) + P.fl;
    Lr.L.rotation.set(lrx, 0, P.lrz); Lr.K.rotation.x = kr; Lr.F.rotation.x = -(lrx + kr + prx) * (1 - fall) + P.fr;
    // Schild
    if (this.shieldP) {
      const b = s.block || 0, W = this.shieldScaleW || 1;
      this.shieldP.position.set(lerp(0.19 * W, 0.04, b), lerp(D.torsoH * 0.35, D.torsoH * 0.6, b), lerp(-0.01, 0.17 * W, b));
      this.shieldP.rotation.set(0, lerp(Math.PI / 2 - 0.15, 0, b), 0);
      this.shieldP.scale.setScalar(lerp(1, 1.05, b));
    }
    // Zöpfe und Umhang schwingen nach (gedämpfte Federn)
    const S = this.sec, pitch = sx + prx + (hx - sx * 0.45);
    if (this.braids.length) {
      const tgt = clamp(0.22 + Math.abs(vF) * 0.05 + this.accF * 0.02 - pitch, -0.6, 1.4);
      S.bvx += ((tgt - S.bx) * 70 - S.bvx * 7) * dt; S.bx += S.bvx * dt;
      const zt = clamp(-this.turn * 0.05, -0.5, 0.5);
      S.bvz += ((zt - S.bz) * 55 - S.bvz * 6) * dt; S.bz += S.bvz * dt;
      const whip = clamp(S.bvx * 0.025, -0.3, 0.3);
      for (const Br of this.braids) {
        Br.rotation.x = (roll > 0 ? 0.25 : S.bx) + (Br.userData.rx0 || 0); Br.rotation.z = Br.userData.side * 0.12 + S.bz;
        const segs = Br.userData.segs; for (let i = 1; i < segs.length; i++) segs[i].rotation.x = whip * (0.4 + i * 0.15);
      }
    }
    if (this.cloakP) {
      const legBack = Math.max(llx, lrx, 0);
      const tgt = clamp(Math.max(0.06 + Math.abs(vF) * 0.075 + this.accF * 0.012, legBack * 0.65 + 0.04) - (sx + prx) * 0.9, -0.2, 1.3);
      S.cvx += ((tgt - S.cx) * 60 - S.cvx * 8) * dt; S.cx += S.cvx * dt;
      this.cloakP.rotation.set(roll > 0 ? 0.2 : S.cx, 0, clamp(-this.turn * 0.03, -0.3, 0.3));
    }
    // Blinzeln
    this.blinkT -= dt;
    if (this.blinkT < 0) { this.blinkT = 2 + Math.random() * 3.5; this.blinkD = 0.12; }
    this.blinkD -= dt;
    this.eyes.scale.y = this.blinkD > 0 || fall > 0.6 ? 0.15 : 1;
  }
  dispose() { this.M.dispose(); }
}
function shade(hex, k) { const c = new THREE.Color(hex); c.offsetHSL(0, 0, k); return '#' + c.getHexString(); }
function mixHex(a, b, k) { return '#' + new THREE.Color(a).lerp(new THREE.Color(b), k).getHexString(); }

// ---------- Vierbeiner ----------
const TROT = [0, Math.PI, Math.PI, 0], GALLOP = [0, 0.5, Math.PI, Math.PI + 0.5];
export class Quad {
  constructor(o) {
    this.o = Object.assign({ len: 1, legH: 0.45, bodyH: 0.4, bodyW: 0.35, color: '#777', color2: '#aaa', head: 0.3, snout: 0.15 }, o);
    this.M = new MatSet(); this.root = new THREE.Group(); this.t = Math.random() * 10; this.phase = 0;
    this.P = { hx: 0, hy: 0, bx: 0, by: 0, bz: 0, rz: 0 }; this.lookY = 0; this.stepped = false;
    const O = this.o, M = this.M, c = M.get(O.color), c2 = M.get(O.color2), dark = M.get('#1d1612');
    const CB = chamfer(0.28), CBs = chamfer(0.36);
    this.body = grp(this.root, 0, O.legH + O.bodyH / 2, 0);
    const bg = grp(this.body);
    rb(bg, CB, c, O.bodyW, O.bodyH, O.len, 0, 0, 0);
    rb(bg, CBs, c, O.bodyW * 1.06, O.bodyH * 1.06, O.len * 0.42, 0, O.bodyH * 0.03, O.len * 0.26);
    if (O.wool) { for (let i = 0; i < 6; i++) gm(bg, GEO.ico, M.get('#f1ede4'), O.bodyW * 1.1, O.bodyH * 1.1, O.len * 0.45, 0, 0.03, (i / 5 - 0.5) * O.len * 0.6); }
    if (O.mane) rb(bg, CBs, M.get(O.mane), O.bodyW * 1.12, O.bodyH * 0.5, O.len * 0.42, 0, O.bodyH * 0.35, O.len * 0.25);
    if (O.hump) rb(bg, CBs, c, O.bodyW * 0.9, O.bodyH * 0.38, O.len * 0.36, 0, O.bodyH * 0.55, O.len * 0.2);
    rb(bg, CB, c2, O.bodyW * 0.8, O.bodyH * 0.2, O.len * 0.8, 0, -O.bodyH * 0.45, 0);
    this.headP = grp(this.body, 0, O.bodyH * 0.25, O.len / 2);
    const H = O.head;
    const hg = grp(this.headP);
    rb(hg, chamfer(0.3, 0.1, 0), c, H * 0.86, H * 0.82, H, 0, 0, H * 0.4);
    rb(hg, chamfer(0.3, 0.15, 0), c2, H * 0.52, H * 0.42, O.snout + 0.04, 0, -H * 0.15, H * 0.9 + O.snout / 2 - 0.05);
    rb(hg, CBs, dark, H * 0.22, H * 0.15, 0.035, 0, -H * 0.04, H * 0.9 + O.snout);
    for (const s of [-1, 1]) {
      bx(hg, O.glow ? M.get('#ffef8a', '#ffb000') : dark, 0.036, 0.036, 0.02, s * H * 0.28, H * 0.12, H * 0.9);
      if (O.ears) rb(hg, chamfer(0.2, -0.4, 0), c, H * 0.2, H * 0.36, 0.05, s * H * 0.28, H * 0.5, H * 0.25, 0, 0, s * 0.2);
      if (O.roundEars) gm(hg, GEO.sph, c, H * 0.25, H * 0.25, H * 0.12, s * H * 0.35, H * 0.4, H * 0.2);
      if (O.tusks) bx(hg, M.get('#f1ead6'), 0.03, 0.12, 0.03, s * H * 0.25, -H * 0.05, H * 0.95 + O.snout * 0.8, 0.5, 0, 0);
    }
    // Beine mit Knie (vorn nach hinten gebeugt, hinten nach vorn)
    this.legsArr = [];
    const hip = O.legH + O.bodyH * 0.25, up = hip * 0.52, lo = hip - up;
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const L = grp(this.body, sx * O.bodyW * 0.32, -O.bodyH * 0.25, sz * O.len * 0.38);
      rb(grp(L), chamfer(0.3, 0.25, 0.1), c, O.bodyW * 0.3, up * 1.15, O.bodyW * 0.32, 0, -up / 2, 0);
      const K = grp(L, 0, -up, 0);
      const kg = grp(K);
      rb(kg, chamfer(0.3, 0.15, 0), c, O.bodyW * 0.22, lo, O.bodyW * 0.24, 0, -lo / 2 + 0.01, 0);
      rb(kg, CBs, dark, O.bodyW * 0.26, 0.05, O.bodyW * 0.3, 0, -lo + 0.025, 0.012);
      this.legsArr.push({ L, K, front: sz > 0 });
    }
    if (O.tail) {
      this.tail = grp(this.body, 0, O.bodyH * 0.25, -O.len / 2);
      rb(grp(this.tail), chamfer(0.3, 0.3, 0.3), O.tailColor ? M.get(O.tailColor) : c, O.bodyW * 0.24, O.tail, O.bodyW * 0.24, 0, -O.tail / 2, 0, 0, 0, 0);
      this.tail.rotation.x = 2.2;
    }
    bakeAll(this.root, this.M);
  }
  setHeight(s) { this.root.scale.setScalar(s); this.h = s; }
  flash(c, k) { this.M.flash(c, k); }
  update(dt, s) {
    dt = Math.min(dt, 0.05);
    this.t += dt;
    const speed = s.dead ? 0 : s.speed || 0, O = this.o, sc = this.h || 1;
    const before = this.phase;
    this.phase += (dt * speed * 4.6) / Math.max(0.4, sc * (O.legH + O.bodyH * 0.25) * 2.2);
    this.stepped = speed > 0.8 && Math.floor(this.phase / Math.PI) !== Math.floor(before / Math.PI);
    const mv = clamp(speed / 3, 0, 1), gal = clamp((speed - 7) / 4, 0, 1);
    const amp = mv * (0.55 + 0.25 * gal), ph = this.phase;
    // Trab: diagonale Paare; schnell: Galopp (vorn und hinten paarweise)
    const offs = TROT.map((o, i) => lerp(o, GALLOP[i], gal));
    this.legsArr.forEach((Lg, i) => {
      const a = ph + offs[i], swing = Math.sin(a), fwd = Math.cos(a);
      Lg.L.rotation.x = -swing * amp;
      Lg.K.rotation.x = (Lg.front ? 1 : -1) * Math.max(0, fwd) * amp * 1.2;
    });
    const T = { hx: Math.sin(this.t * 1.5) * 0.05, hy: 0, bx: Math.sin(2 * ph) * 0.03 * mv - gal * Math.sin(ph) * 0.12, by: Math.abs(Math.cos(ph)) * 0.035 * amp, bz: 0, rz: 0 };
    T.hx += -Math.sin(2 * ph) * 0.05 * mv;
    if (s.action === 'bite') { const a = s.at; const k = a < 0.45 ? -0.4 * ease(a / 0.45) : a < 0.65 ? lerp(-0.4, 0.5, ease((a - 0.45) / 0.2)) : lerp(0.5, 0, ease((a - 0.65) / 0.35)); T.hx = k; T.bz = Math.max(0, k) * O.len * 0.4 - Math.max(0, -k) * O.len * 0.1; T.bx = -k * 0.15; }
    let rear = 0;
    if (s.action === 'rear') { const a = s.at; rear = a < 0.55 ? ease(a / 0.55) : a < 0.7 ? 1 - ease((a - 0.55) / 0.15) : 0; T.bx = -rear * 0.9; T.by += rear * O.len * 0.25; T.hx = -rear * 0.3; }
    if (s.action === 'charge') { T.hx = 0.35; T.bx += 0.06; }
    if (s.action === 'paw') { T.hx = 0.3; T.bx = 0.08; }
    if (s.action === 'peck') { T.hx = Math.max(0, Math.sin(this.t * 10)) * 0.8; }
    if (s.look && !s.action) {
      const rp = this.root.position, ry = this.root.rotation.y, dx = s.look.x - rp.x, dz = s.look.z - rp.z;
      const yaw = Math.atan2(dx * Math.cos(ry) - dz * Math.sin(ry), dx * Math.sin(ry) + dz * Math.cos(ry));
      if (Math.abs(yaw) < 1.8) T.hy = clamp(yaw, -0.8, 0.8);
    }
    const P = this.P, k = expK(dt, 20);
    for (const key in T) P[key] += (T[key] - P[key]) * k;
    if (rear > 0) for (const i of [0, 1]) { this.legsArr[i].L.rotation.x = -rear * 1.2; this.legsArr[i].K.rotation.x = rear * 1.4; }
    if (s.action === 'paw') { this.legsArr[0].L.rotation.x = -0.4 + Math.sin(this.t * 14) * 0.6; this.legsArr[0].K.rotation.x = 0.8; }
    const hu = s.hurt || 0;
    let bodyX = P.bx + 0.15 * hu, by = O.legH + O.bodyH / 2 + P.by, rz = 0;
    if (s.dead > 0) {
      const d = ease(s.dead); rz = (Math.PI / 2) * d; by = lerp(by, O.bodyW * 0.5, d);
      for (const Lg of this.legsArr) { Lg.L.rotation.x = lerp(Lg.L.rotation.x, Lg.front ? -0.4 : 0.4, d); Lg.K.rotation.x = lerp(Lg.K.rotation.x, 0, d); }
    }
    this.headP.rotation.set(P.hx - hu * 0.3, P.hy, 0);
    this.body.position.set(0, by, P.bz); this.body.rotation.set(bodyX, 0, rz);
    if (this.tail) { this.tail.rotation.x = 2.2 - mv * 0.5 + Math.sin(this.t * 4) * 0.05; this.tail.rotation.z = Math.sin(this.t * (speed > 0.5 ? 9 : 3)) * 0.4; }
  }
  dispose() { this.M.dispose(); }
}

// ---------- Huhn ----------
export class Chicken {
  // Rundes Huhn: Körper als Ei, Flügel klappen an der Seite auf (nicht wie ein Propeller),
  // Schwanzfedern, Kamm, Kehllappen, Beine mit Knie. Kopf nickt beim Laufen vor und zurück.
  constructor(color = '#f3efe6') {
    this.M = new MatSet(); this.root = new THREE.Group(); this.t = Math.random() * 10; this.phase = 0; this.flapA = 0;
    const M = this.M, c = M.get(color), wing = M.get(shade(color, -0.07)), tail = M.get(shade(color, -0.12));
    const beak = M.get('#e8a43a'), red = M.get('#d6352c'), leg = M.get('#e0a03a');
    this.body = grp(this.root, 0, 0.24, 0);
    gm(this.body, GEO.sph, c, 0.28, 0.24, 0.36, 0, 0, 0);
    gm(this.body, GEO.sph, c, 0.2, 0.18, 0.2, 0, 0.04, 0.12);
    // Schwanz
    this.tail = grp(this.body, 0, 0.06, -0.15);
    for (const [x, rx, l] of [[-0.035, -0.55, 0.16], [0.035, -0.55, 0.16], [0, -0.85, 0.18]]) gm(this.tail, GEO.sph, tail, 0.06, l, 0.05, x, 0.06, -0.02, rx, 0, x * 4);
    // Flügel: Gelenk oben an der Seite, klappt nach außen auf
    this.wings = [];
    for (const sd of [-1, 1]) {
      const W = grp(this.body, sd * 0.125, 0.05, 0.01);
      gm(W, GEO.sph, wing, 0.05, 0.16, 0.26, sd * 0.01, -0.06, -0.02, 0.12, 0, 0);
      W.userData.s = sd; this.wings.push(W);
    }
    // Hals und Kopf
    this.neck = grp(this.body, 0, 0.1, 0.13);
    gm(this.neck, GEO.sph, c, 0.13, 0.16, 0.13, 0, 0.04, 0.01);
    this.head = grp(this.neck, 0, 0.12, 0.02);
    gm(this.head, GEO.sph, c, 0.12, 0.12, 0.13, 0, 0.02, 0);
    gm(this.head, GEO.cone4, beak, 0.045, 0.07, 0.04, 0, 0.01, 0.085, Math.PI / 2, Math.PI / 4, 0);
    for (const [z, y, r] of [[0.03, 0.09, 0.045], [0, 0.1, 0.05], [-0.035, 0.085, 0.042]]) gm(this.head, GEO.sph, red, 0.025, r, r, 0, y, z);
    gm(this.head, GEO.sph, red, 0.025, 0.05, 0.03, 0, -0.04, 0.055);
    for (const sd of [-1, 1]) { bx(this.head, M.get('#f4efe6'), 0.006, 0.03, 0.03, sd * 0.058, 0.03, 0.03); bx(this.head, M.get('#111'), 0.008, 0.018, 0.018, sd * 0.06, 0.03, 0.034); }
    // Beine
    this.legs = [];
    for (const sd of [-1, 1]) {
      const L = grp(this.body, sd * 0.055, -0.1, 0.0);
      gm(L, GEO.sph, c, 0.08, 0.08, 0.09, 0, 0.0, 0);
      const K = grp(L, 0, -0.05, 0);
      bx(K, leg, 0.022, 0.1, 0.022, 0, -0.04, 0);
      const F = grp(K, 0, -0.09, 0);
      for (const a of [-0.45, 0, 0.45]) bx(F, leg, 0.012, 0.01, 0.06, Math.sin(a) * 0.02, 0, 0.025, 0, a, 0);
      L.userData.k = K; this.legs.push(L);
    }
    this.root.traverse((m) => { if (m.isMesh) m.castShadow = true; });
  }
  setHeight(s) { this.root.scale.setScalar(s); }
  flash(c, k) { this.M.flash(c, k); }
  update(dt, s) {
    this.t += dt; const sp = s.speed || 0, run = Math.min(1, sp / 3);
    this.phase += dt * (s.carried ? 22 : 4 + sp * 7);
    const ph = this.phase;
    // Beine: Schritt mit Knie, im Griff strampeln
    for (let i = 0; i < 2; i++) {
      const L = this.legs[i], o = i ? Math.PI : 0;
      const a = s.carried ? Math.sin(ph + o) * 0.9 : Math.sin(ph + o) * 0.75 * Math.min(1, sp);
      L.rotation.x = a; L.userData.k.rotation.x = s.carried ? 0.6 : Math.max(0, -Math.cos(ph + o)) * 0.9 * Math.min(1, sp);
    }
    // Flügel: beim Rennen oder im Griff aufgeregt flattern, sonst angelegt
    const want = s.carried ? 1 : run > 0.7 ? 0.7 : 0;
    this.flapA += (want - this.flapA) * Math.min(1, dt * 8);
    const flap = this.flapA * (0.55 + Math.sin(this.t * (s.carried ? 34 : 26)) * 0.55);
    for (const W of this.wings) W.rotation.z = -W.userData.s * flap;
    this.tail.rotation.x = Math.sin(this.t * 3) * 0.06 - run * 0.15;
    // Kopf nickt beim Laufen (typisches Hühnerruckeln), pickt im Stehen
    if (sp < 0.3 && !s.carried) { this.neck.rotation.x = Math.max(0, Math.sin(this.t * 3.2)) ** 3 * 1.1; this.neck.position.z = 0.13; }
    else { this.neck.rotation.x = -0.15 * run; this.neck.position.z = 0.13 + (((ph / Math.PI) % 1) < 0.5 ? 0.025 : -0.01); }
    this.body.rotation.x = run * 0.18;
    this.body.position.y = 0.24 + (s.carried ? 0 : Math.abs(Math.sin(ph)) * 0.035 * Math.min(1, sp));
    this.body.rotation.z = s.dead > 0 ? s.dead * 1.5 : Math.sin(ph) * 0.06 * run;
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
export function hairColor(name) { return { blond: '#e2c26a', rot: '#b5532a', kupfer: '#8e4a24', kastanie: '#6a3820', braun: '#6b4428', schwarz: '#26201c', weiss: '#e8e3da' }[name] || name; }
// Länge der Locken je Kapitel (als Kind kürzer)
const HAIRLEN = { 1: 0.6, 2: 0.78, 3: 0.92, 4: 1.0, 5: 1.1 };

export const HERO_STAGE = {
  1: { age: 6, hMin: 1.1, hMax: 1.26, wMin: 0.9, wMax: 0.96, headRatio: 0.19, gear: { tunic: '#6f9fc7', pants: '#6b5a45', boots: '#5a3d26', hairStyle: 'pigtails', weapon: 'woodsword' } },
  2: { age: 12, hMin: 1.45, hMax: 1.6, wMin: 0.98, wMax: 1.06, headRatio: 0.16, gear: { tunic: '#4f7f4a', pants: '#5a4a38', boots: '#3d2b1d', hairStyle: 'braids', weapon: 'axe', fur: '#8a6a4a' } },
  3: { age: 16, hMin: 1.68, hMax: 1.78, wMin: 1.1, wMax: 1.2, headRatio: 0.145, gear: { tunic: '#8a3b2e', pants: '#4a3a2c', boots: '#3d2b1d', hairStyle: 'braids', weapon: 'sword', armor: 'leather', shield: '#b8322a', shield2: '#efe6cf', bracers: '#5a3d26' } },
  4: { age: 20, hMin: 1.82, hMax: 1.9, wMin: 1.25, wMax: 1.36, headRatio: 0.135, gear: { tunic: '#2d4f6b', pants: '#3a3a3a', boots: '#2b1f16', hairStyle: 'braids', weapon: 'bigaxe', armor: 'mail', helmet: 'steel', cloak: '#2d4f6b', shield: '#2c5d8a', shield2: '#e8d8b0', bracers: '#4a3a2c' } },
  5: { age: 25, hMin: 1.92, hMax: 2.0, wMin: 1.4, wMax: 1.52, headRatio: 0.13, gear: { tunic: '#2d4f6b', pants: '#3a3a3a', boots: '#2b1f16', hairStyle: 'braids', weapon: 'runeaxe', armor: 'mail', cloak: '#6b5a4a', fur: '#e2d6c2', warpaint: true, shield: '#1f3550', shield2: '#c9a046', bracers: '#3a2a1c' } },
};
// look: { hair, skin, eyes, style ('locken'|'braids'|'long'|'bun'), freckles } – alles optional (alte Spielstände)
export function buildHero(chapter, look, extra = {}) {
  const st = HERO_STAGE[chapter];
  const style = look.style === 'braids' ? st.gear.hairStyle : look.style || st.gear.hairStyle;
  return new Humanoid({ female: true, skin: look.skin || '#eac0a0', hair: hairColor(look.hair || 'blond'), eyes: look.eyes || '#3b6a96', headRatio: st.headRatio, width: st.wMin, ...st.gear, hairStyle: style, hairLen: HAIRLEN[chapter], freckles: !!look.freckles, ...extra });
}

// ---------- Drache (für den Vorspann) ----------
// Blick nach +z. Hals, Schwanz und Flügel sind Gelenkketten; die Flughaut wird
// in jedem Bild aus den Flügelknochen neu gespannt, damit sie nie aufreißt.
export class Dragon {
  constructor() {
    const M = this.M = new MatSet();
    this.root = new THREE.Group();
    this.t = 0; this.ph = 0;
    this.st = { flap: 0, spread: 0, fly: 0, neckP: 0, neckY: 0, headP: 0, jaw: 0, glow: 0, rear: 0, crouch: 0, tuck: 0 };
    const red = M.get('#7a2216'), dark = M.get('#4e140c'), belly = M.get('#8e4a2a'), horn = M.get('#e8dec6'), claw = M.get('#231c19'), spike = M.get('#36110b');
    const CB = chamfer(0.3), CBs = chamfer(0.22), CBt = chamfer(0.26, 0.18, 0.1);
    // Körper
    this.body = grp(this.root, 0, 2.7, 0);
    rb(this.body, CB, red, 2.3, 2.0, 4.4, 0, 0, -0.2);
    rb(this.body, CB, red, 2.7, 2.35, 2.3, 0, 0.22, 1.35);
    rb(this.body, CBs, belly, 1.75, 0.55, 3.9, 0, -0.88, 0.2);
    for (let i = 0; i < 7; i++) gm(this.body, GEO.cone4, spike, 0.42 - i * 0.03, 0.8 - i * 0.05, 0.5, 0, 1.2 + (i < 2 ? 0.18 : 0) - i * 0.03, 2.0 - i * 0.7, -0.45, Math.PI / 4, 0);
    // Hals: fünf Glieder, vom Brustkorb nach vorn oben
    this.neck = []; let par = this.body, p = [0, 0.95, 2.2];
    for (let i = 0; i < 5; i++) {
      const g = grp(par, p[0], p[1], p[2]), s = 1.2 - i * 0.08;
      rb(g, CB, red, s, s * 0.95, 1.05, 0, 0, 0.42);
      rb(g, CBs, belly, s * 0.5, s * 0.22, 0.95, 0, -s * 0.44, 0.42);
      gm(g, GEO.cone4, spike, 0.26, 0.55, 0.34, 0, s * 0.55, 0.3, -0.5, Math.PI / 4, 0);
      this.neck.push(g); par = g; p = [0, 0, 0.86];
    }
    // Kopf mit Hörnern, glühenden Augen und Kiefer
    const head = this.head = grp(par, 0, 0, 0.7); head.scale.setScalar(1.45);
    rb(head, CB, red, 1.2, 0.9, 1.25, 0, 0.12, 0.35);
    rb(head, CBt, red, 0.82, 0.52, 1.4, 0, 0.02, 1.5);
    rb(head, CBs, dark, 0.86, 0.16, 1.1, 0, 0.3, 1.25);
    for (const s of [-1, 1]) {
      rb(head, CBs, dark, 0.36, 0.2, 0.72, s * 0.4, 0.52, 0.6, 0.22, 0, s * 0.25);
      gm(head, GEO.cone6, horn, 0.24, 1.7, 0.24, s * 0.42, 0.82, -0.62, -1.15, 0, -s * 0.3);
      gm(head, GEO.cone6, horn, 0.16, 0.95, 0.16, s * 0.6, 0.2, -0.38, -1.4, 0, -s * 0.7);
      gm(head, GEO.cone4, spike, 0.14, 0.5, 0.1, s * 0.62, -0.05, 0.2, -1.2, 0, -s * 1.2);
      rb(head, CBs, claw, 0.1, 0.07, 0.12, s * 0.2, 0.3, 2.15);
      for (let k = 0; k < 4; k++) gm(head, GEO.cone4, horn, 0.08, 0.22, 0.08, s * 0.32, -0.3, 1.0 + k * 0.28, Math.PI, 0, 0);
    }
    const eye = M.get('#ffd24a', '#ffb01e');
    for (const s of [-1, 1]) rb(head, BOX, eye, 0.1, 0.1, 0.2, s * 0.53, 0.33, 0.82, 0, s * 0.3, 0);
    this.mouthMat = M.get('#ff7a2a', '#ff4a10');
    rb(head, BOX, this.mouthMat, 0.5, 0.06, 1.3, 0, -0.24, 1.25);
    this.jaw = grp(head, 0, -0.26, 0.15);
    rb(this.jaw, CB, red, 0.74, 0.26, 2.05, 0, -0.12, 1.0);
    rb(this.jaw, CBs, belly, 0.5, 0.1, 1.7, 0, -0.26, 0.85);
    for (const s of [-1, 1]) for (let k = 0; k < 4; k++) gm(this.jaw, GEO.cone4, horn, 0.08, 0.2, 0.08, s * 0.28, 0.08, 0.75 + k * 0.28);
    rb(this.jaw, BOX, M.get('#5a1410', '#3a0804'), 0.46, 0.05, 1.5, 0, 0.02, 0.95);
    // Schwanz: neun Glieder mit Stacheln und einer Spitze am Ende
    this.tail = []; par = this.body; p = [0, 0.15, -2.3];
    for (let i = 0; i < 9; i++) {
      const g = grp(par, p[0], p[1], p[2]), s = 1.0 - i * 0.095;
      rb(g, CB, red, s, s * 0.88, 0.98, 0, 0, -0.45);
      if (i % 2 === 0) gm(g, GEO.cone4, spike, 0.25 * s + 0.08, 0.5 * s + 0.15, 0.3, 0, s * 0.5, -0.4, -0.6, Math.PI / 4, 0);
      this.tail.push(g); par = g; p = [0, 0, -0.86];
    }
    rb(par, CBs, dark, 0.95, 0.12, 1.0, 0, 0, -1.2, 0, Math.PI / 4, 0);
    // Beine: hinten kräftig, vorn kleiner, je drei Krallen
    const claws = (g, z) => { for (let k = -1; k <= 1; k++) gm(g, GEO.cone4, claw, 0.12, 0.42, 0.12, k * 0.2, -0.15, z, Math.PI / 2 + 0.2, 0, 0); };
    this.legs = [];
    for (const s of [-1, 1]) {
      const L = grp(this.body, s * 1.05, -0.3, -1.35);
      rb(L, CB, red, 0.85, 1.6, 1.35, 0, -0.45, 0.12);
      const K = grp(L, 0, -1.2, 0.45);
      rb(K, CB, red, 0.5, 1.15, 0.55, 0, -0.45, -0.22, 0.45, 0, 0);
      const A = grp(K, 0, -0.95, -0.5);
      rb(A, CBs, dark, 0.62, 0.3, 1.0, 0, -0.1, 0.35); claws(A, 0.95);
      const F = grp(this.body, s * 1.1, -0.15, 1.65);
      rb(F, CB, red, 0.58, 1.3, 0.68, 0, -0.55, 0);
      const E = grp(F, 0, -1.15, -0.1);
      rb(E, CB, red, 0.44, 1.1, 0.46, 0, -0.5, 0.1);
      const W = grp(E, 0, -1.1, 0.2);
      rb(W, CBs, dark, 0.52, 0.26, 0.72, 0, -0.12, 0.25); claws(W, 0.72);
      this.legs.push({ L, K, A, F, E, W });
    }
    // Flügel: Oberarm, Unterarm, drei Finger; links gespiegelt
    this.wings = [];
    const bone = (g, a, b, t) => { const dx = b[0] - a[0], dz = b[2] - a[2], l = Math.hypot(dx, dz); rb(g, CBs, dark, l, t, t, (a[0] + b[0]) / 2, 0, (a[2] + b[2]) / 2, 0, Math.atan2(-dz, dx), 0); };
    const FING = [[6.6, 0, -0.5], [5.3, 0, -2.7], [3.4, 0, -3.8]];
    for (const s of [1, -1]) {
      const R = grp(this.body, s * 1.0, 0.95, 0.9); R.scale.x = s;
      const S = grp(R);
      rb(S, CB, red, 3.4, 0.42, 0.5, 1.6, 0, 0.15, 0, -0.09, 0);
      const E = grp(S, 3.2, 0, 0.3);
      rb(E, CB, red, 3.1, 0.3, 0.34, 1.5, 0, 0, 0, 0, 0);
      gm(E, GEO.cone4, horn, 0.14, 0.5, 0.14, 3.15, 0.1, 0.3, Math.PI / 2 - 0.3, 0, 0);
      for (const f of FING) bone(E, [3.0, 0, 0], f, 0.13);
      this.wings.push({ R, S, E });
    }
    bakeAll(this.root, M);
    // Flughaut: ein Netz je Flügel, Punkte in Flügelwurzel-Koordinaten
    this.memMat = new THREE.MeshLambertMaterial({ color: '#8e2c1c', side: THREE.DoubleSide, flatShading: true });
    M.all.push(this.memMat);
    const W0 = [3.0, 0, 0], J = [0.1, 0, -3.45];
    const mid = (a, b, k) => [lerp((a[0] + b[0]) / 2, W0[0], k), 0, lerp((a[2] + b[2]) / 2, W0[2], k)];
    // [Knochen (0 = Schulter, 1 = Ellbogen), Punkt]
    const E_ = (q) => [1, q], S_ = (q) => [0, q];
    const tri = [
      [E_(W0), E_(FING[0]), E_(mid(FING[0], FING[1], 0.22))], [E_(W0), E_(mid(FING[0], FING[1], 0.22)), E_(FING[1])],
      [E_(W0), E_(FING[1]), E_(mid(FING[1], FING[2], 0.2))], [E_(W0), E_(mid(FING[1], FING[2], 0.2)), E_(FING[2])],
      [E_(W0), E_(FING[2]), E_(mid(FING[2], J, 0.18))], [E_(W0), E_(mid(FING[2], J, 0.18)), E_(J)],
      [E_(W0), E_(J), E_([0, 0, 0])],
      [S_([0, 0, 0]), E_([0, 0, 0]), E_(J)], [S_([0, 0, 0]), E_(J), S_([1.7, 0, -2.75])], [S_([0, 0, 0]), S_([1.7, 0, -2.75]), S_([-0.4, -0.3, -2.7])],
    ];
    this.memPts = tri.flat();
    for (const w of this.wings) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.memPts.length * 3), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.memPts.length * 3), 3));
      M.geos.push(g);
      w.mem = new THREE.Mesh(g, this.memMat); w.mem.castShadow = true; w.mem.frustumCulled = false;
      w.R.add(w.mem);
    }
    this.update(0, {});
  }
  // s: { flap, rate, spread, fly, neckP, neckY, headP, jaw, glow, rear, crouch, tuck } – Zielwerte, werden weich angesteuert
  update(dt, s) {
    this.t += dt; const S = this.st, kf = 1 - Math.exp(-dt * 5), kj = 1 - Math.exp(-dt * 10);
    for (const k in S) if (s[k] !== undefined) S[k] += (s[k] - S[k]) * (k === 'jaw' || k === 'crouch' ? kj : dt ? kf : 1);
    const prev = Math.sin(this.ph);
    this.ph += dt * (s.rate || 1.2) * Math.PI * 2;
    this.downbeat = S.flap > 0.4 && prev > 0 && Math.sin(this.ph) <= 0;
    const t = this.t, rear = S.rear, fly = S.fly;
    // Körper: Aufbäumen um die Hinterbeine, Atmen
    const br = Math.sin(t * 1.3) * 0.04;
    this.body.position.y = 2.7 + rear * 0.75 - S.crouch * 0.5 + br * (1 - fly);
    this.body.rotation.x = -rear * 0.42 + S.crouch * 0.06 + fly * 0.05;
    // Hals: S-Kurve, neckP > 0 senkt den Kopf nach vorn
    const NR = [-0.5, -0.28, -0.02, 0.22, 0.3], NW = [0.3, 0.26, 0.2, 0.14, 0.1];
    for (let i = 0; i < 5; i++) {
      const g = this.neck[i];
      g.rotation.x = lerp(NR[i], NR[i] * 0.2, fly) + S.neckP * NW[i] * 1.8 + rear * (i < 2 ? 0.1 : -0.08);
      g.rotation.y = S.neckY / 5 + Math.sin(t * 0.9 - i * 0.4) * 0.025;
    }
    this.head.rotation.x = 0.12 + S.headP - S.neckP * 0.2 + rear * 0.05;
    // Kopf auf ein Ziel richten (z. B. die Heldin): Hals dreht mit, der Kopf nickt nach
    if (s.aim) {
      this.root.updateWorldMatrix(true, false);
      const tl = _da.copy(s.aim); this.root.worldToLocal(tl);
      S.neckY += (clamp(Math.atan2(tl.x, tl.z), -1.1, 1.1) - S.neckY) * (dt ? kf : 1);
      for (let i = 0; i < 5; i++) this.neck[i].rotation.y = S.neckY / 5;
      this.head.updateWorldMatrix(true, false);
      const hp = _db.setFromMatrixPosition(this.head.matrixWorld), f = _dv.set(0, 0, 1).transformDirection(this.head.matrixWorld);
      const want = _da.copy(s.aim).sub(hp).normalize();
      const err = clamp(Math.asin(clamp(want.y, -1, 1)) - Math.asin(clamp(f.y, -1, 1)), -1, 1);
      this.aimP = (this.aimP || 0) + (err - (this.aimP || 0)) * (dt ? kf : 1);
      this.head.rotation.x = clamp(this.head.rotation.x - this.aimP, -1.2, 1.2);
    } else this.aimP = (this.aimP || 0) * (1 - kf);
    this.jaw.rotation.x = S.jaw * 0.42 + Math.max(0, Math.sin(t * 2.2)) * 0.03;
    this.mouthMat.emissiveIntensity = 0.25 + S.glow * 1.6;
    // Schwanz: Welle, im Flug gestreckt
    for (let i = 0; i < 9; i++) {
      const g = this.tail[i];
      g.rotation.y = Math.sin(t * 1.5 - i * 0.55) * (0.05 + i * 0.012) * (1 - fly * 0.6);
      g.rotation.x = lerp(i === 0 ? 0.32 : -0.035, i === 0 ? 0.05 : 0.0, fly) + Math.sin(t * 1.1 - i * 0.5) * 0.02;
    }
    // Beine: stehen, beim Fliegen anziehen
    const tk = Math.max(fly, S.tuck), cr = S.crouch;
    for (const l of this.legs) {
      l.L.rotation.x = lerp(rear * 0.42 - cr * 0.3, 1.05, tk);
      l.K.rotation.x = lerp(cr * 0.6, -0.4, tk);
      l.A.rotation.x = lerp(-rear * 0.0 - cr * 0.3, 0.9, tk);
      l.F.rotation.x = lerp(-rear * 0.9 - cr * 0.2, 0.75, tk);
      l.E.rotation.x = lerp(-rear * 0.7 + cr * 0.4, -1.5, tk);
      l.W.rotation.x = lerp(rear * 0.5, 0.6, tk);
    }
    // Flügel: Gleiten, Schlagen, drohend gespreizt
    const ph = this.ph, sn = Math.sin(ph);
    const fz = 0.22 + sn * 0.9, fy = 0.08 + Math.cos(ph) * 0.12, ez = -0.4 * Math.sin(ph - 0.9), ey = -0.12 - Math.max(0, -sn) * 0.25;
    const gz = 0.06, gy = 0.05, gez = 0.06, gey = -0.05;
    const pz = 0.72, py = 0.42, pez = -0.28, pey = -0.75;
    for (const w of this.wings) {
      w.S.rotation.z = lerp(lerp(gz, fz, S.flap), pz, S.spread) + Math.sin(t * 0.8) * 0.03;
      w.S.rotation.y = lerp(lerp(gy, fy, S.flap), py, S.spread);
      w.E.rotation.z = lerp(lerp(gez, ez, S.flap), pez, S.spread);
      w.E.rotation.y = lerp(lerp(gey, ey, S.flap), pey, S.spread);
      w.S.rotation.x = lerp(0, -0.12 * Math.cos(ph), S.flap);
      this.stretch(w);
    }
  }
  stretch(w) {
    w.S.updateMatrix(); w.E.updateMatrix();
    const mS = w.S.matrix, mSE = _dm.multiplyMatrices(w.S.matrix, w.E.matrix);
    const pa = w.mem.geometry.attributes.position, na = w.mem.geometry.attributes.normal, P = this.memPts;
    for (let i = 0; i < P.length; i++) { _dv.fromArray(P[i][1]).applyMatrix4(P[i][0] ? mSE : mS); pa.setXYZ(i, _dv.x, _dv.y, _dv.z); }
    for (let i = 0; i < P.length; i += 3) {
      _da.fromBufferAttribute(pa, i); _db.fromBufferAttribute(pa, i + 1); _dv.fromBufferAttribute(pa, i + 2);
      _db.sub(_da); _dv.sub(_da); _db.cross(_dv).normalize();
      for (let k = 0; k < 3; k++) na.setXYZ(i + k, _db.x, _db.y, _db.z);
    }
    pa.needsUpdate = true; na.needsUpdate = true;
  }
  // Maulspitze und Blickrichtung des Kopfes in Weltkoordinaten
  mouth(out) { this.head.updateWorldMatrix(true, false); return out.set(0, -0.2, 2.25).applyMatrix4(this.head.matrixWorld); }
  headDir(out) { this.head.updateWorldMatrix(true, false); return out.set(0, 0, 1).transformDirection(this.head.matrixWorld); }
  dispose() { this.M.dispose(); }
}
const _dm = new THREE.Matrix4(), _dv = new THREE.Vector3(), _da = new THREE.Vector3(), _db = new THREE.Vector3();
