// Welt: Gelände, Wasser, Himmel, Bäume, Gebäude, Kollisionen
import * as THREE from 'three';
import { clamp, lerp, smooth, fbm, noise2, rng, segDist } from './util.js';
import { skyMaterial, buildCloudGroup, heightTexture, waterMaterial, detailTerrain, Grass } from './natur.js';

export const WATER_Y = 0;

// Wichtige Orte (x, z)
export const PL = {
  village: [0, 0],
  homeDoor: [-26, 30],
  spawn: [-23, 33],
  hall: [0, -34],
  hallFront: [0, -24],
  yard: [-42, 2],
  smith: [25, 3],
  pen: [10, 34],
  stones: [44, 15],
  well: [0, 6],
  dock: [3, 106],
  ship: [10, 110],
  pasture: [-88, -30],
  forestEdge: [-14, -78],
  boar: [-72, -150],
  bear: [36, -196],
  campGate: [150, -12],
  camp: [182, -12],
  pass: [118, -112],
  arena: [172, -206],
  rune1: [126, -150],
  rune2: [206, -168],
  rune3: [150, -236],
  island: [-175, 255],
  beach: [-128, 212],
  fortress: [-180, 262],
  gate: [-180, 240],
  islandShip: [-112, 196],
};

const MOUNT = [235, -265];
const PATHS = [
  [[0, -26], [-6, -60], [-14, -95], [-40, -130], [-70, -150]],
  [[-14, -95], [10, -140], [36, -190]],
  [[20, 0], [70, -6], [110, -8], [150, -12]],
  [[110, -8], [115, -60], [120, -110], [130, -150], [160, -190], [172, -206]],
  [[-30, -4], [-60, -18], [-88, -30]],
  [[0, 20], [2, 60], [3, 90]],
  [[-128, 212], [-160, 225], [-180, 240]],
];

function rawLand(x, z) {
  let h = 7 + fbm(x * 0.007 + 3.1, z * 0.007 - 1.7, 4) * 10;
  const dm = Math.hypot(x - MOUNT[0], z - MOUNT[1]);
  h += 88 * Math.exp(-(dm * dm) / (125 * 125)) * (0.8 + 0.35 * (fbm(x * 0.02, z * 0.02, 3) * 0.5 + 0.5));
  // Randberge im Norden und Westen
  h += smooth(250, 320, -z) * 40 + smooth(250, 320, -x) * 40 + smooth(260, 320, x) * 30;
  return h;
}
function flat(h, x, z, cx, cz, r, target, blend) {
  const t = 1 - smooth(r, r + blend, Math.hypot(x - cx, z - cz));
  return h * (1 - t) + target * t;
}
const CAMP_H = Math.max(4, rawLand(PL.camp[0], PL.camp[1]));
const ARENA_H = rawLand(PL.arena[0], PL.arena[1]);
const PATH_FLAT = PATHS.slice(0, 5);

export function heightAt(x, z) {
  let h = rawLand(x, z);
  // Pfade etwas einebnen (Wege im Gebirge)
  h = flat(h, x, z, PL.village[0], PL.village[1], 62, 5.2, 24);
  h = flat(h, x, z, PL.camp[0], PL.camp[1], 34, CAMP_H, 18);
  h = flat(h, x, z, PL.arena[0], PL.arena[1], 34, ARENA_H, 22);
  // Küste
  const coast = 98 + fbm(x * 0.012 + 7, 1.3, 3) * 14 - smooth(150, 250, Math.abs(x)) * 10;
  const s = smooth(coast - 18, coast + 16, z);
  h = h * (1 - s) + -7 * s;
  // Insel
  const di = Math.hypot(x - PL.island[0], (z - PL.island[1]) * 1.1);
  const t = 1 - smooth(52, 90, di);
  if (t > 0) {
    const ih = 5.5 + fbm(x * 0.03, z * 0.03, 2) * 2 + smooth(40, 0, Math.hypot(x - PL.fortress[0] + 30, z - PL.fortress[1] - 20)) * 6;
    h = h * (1 - t) + ih * t;
    h = flat(h, x, z, PL.fortress[0], PL.fortress[1], 30, 6.5, 12);
  }
  return h;
}

export function pathDist(x, z) {
  let d = 1e9;
  for (const p of PATHS) for (let i = 0; i < p.length - 1; i++) {
    const v = segDist(x, z, p[i][0], p[i][1], p[i + 1][0], p[i + 1][1]);
    if (v < d) d = v;
  }
  return d;
}

// ---------- Kollisionen ----------
export class Colliders {
  constructor() { this.cell = 8; this.grid = new Map(); this.list = []; }
  key(i, j) { return i * 73856093 ^ j * 19349663; }
  insert(c, minx, minz, maxx, maxz) {
    const s = this.cell;
    for (let i = Math.floor(minx / s); i <= Math.floor(maxx / s); i++)
      for (let j = Math.floor(minz / s); j <= Math.floor(maxz / s); j++) {
        const k = this.key(i, j);
        let a = this.grid.get(k); if (!a) this.grid.set(k, (a = []));
        a.push(c);
      }
    this.list.push(c);
  }
  circle(x, z, r, tag) { const c = { t: 0, x, z, r, on: true, tag }; this.insert(c, x - r, z - r, x + r, z + r); return c; }
  box(x, z, hx, hz, rot = 0, tag) {
    const c = { t: 1, x, z, hx, hz, c: Math.cos(rot), s: Math.sin(rot), on: true, tag };
    const R = Math.hypot(hx, hz); this.insert(c, x - R, z - R, x + R, z + R); return c;
  }
  // liegt (x, z) in einem Hindernis (mit Rand pad)? Für Gras in Häusern
  inside(x, z, pad = 0) {
    for (const c of this.near(x, z)) {
      if (c.t === 0) { if (Math.hypot(x - c.x, z - c.z) < c.r + pad) return true; }
      else { const dx = x - c.x, dz = z - c.z, lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; if (Math.abs(lx) < c.hx + pad && Math.abs(lz) < c.hz + pad) return true; }
    }
    return false;
  }
  near(x, z) {
    const s = this.cell, i0 = Math.floor(x / s), j0 = Math.floor(z / s), out = new Set();
    for (let i = i0 - 1; i <= i0 + 1; i++) for (let j = j0 - 1; j <= j0 + 1; j++) {
      const a = this.grid.get(this.key(i, j)); if (a) for (const c of a) out.add(c);
    }
    return out;
  }
  // Schiebt Kreis (p.x,p.z,r) aus Hindernissen. Gibt true zurück, wenn etwas getroffen wurde.
  resolve(p, r) {
    let hit = false;
    for (const c of this.near(p.x, p.z)) {
      if (!c.on) continue;
      if (c.t === 0) {
        const dx = p.x - c.x, dz = p.z - c.z, d = Math.hypot(dx, dz), m = c.r + r;
        if (d < m && d > 1e-5) { p.x = c.x + (dx / d) * m; p.z = c.z + (dz / d) * m; hit = true; }
      } else {
        const dx = p.x - c.x, dz = p.z - c.z;
        const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c; // in Box-Koordinaten (Rotation -rot)
        const cx = clamp(lx, -c.hx, c.hx), cz = clamp(lz, -c.hz, c.hz);
        let ox = lx - cx, oz = lz - cz, d = Math.hypot(ox, oz);
        let nx, nz;
        if (d > 1e-5) { if (d >= r) continue; nx = cx + (ox / d) * r; nz = cz + (oz / d) * r; }
        else { // innen
          const px = c.hx - Math.abs(lx), pz = c.hz - Math.abs(lz);
          if (px < pz) { nx = Math.sign(lx || 1) * (c.hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (c.hz + r); }
        }
        // zurück in Weltkoordinaten (Rotation +rot)
        p.x = c.x + nx * c.c + nz * c.s; p.z = c.z - nx * c.s + nz * c.c; hit = true;
      }
    }
    return hit;
  }
}

// ---------- Statisches Batching mit Vertex-Farben ----------
export const VCMAT = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
export function TM(x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  return new THREE.Matrix4().compose(_v.set(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), _s.set(sx, sy, sz));
}
const GEO = {
  box: new THREE.BoxGeometry(1, 1, 1).toNonIndexed(),
  cyl6: new THREE.CylinderGeometry(0.5, 0.5, 1, 6).toNonIndexed(),
  cyl8: new THREE.CylinderGeometry(0.5, 0.5, 1, 8).toNonIndexed(),
  cone4: new THREE.ConeGeometry(0.5, 1, 4).toNonIndexed(),
  cone6: new THREE.ConeGeometry(0.5, 1, 6).toNonIndexed(),
  cone8: new THREE.ConeGeometry(0.5, 1, 8).toNonIndexed(),
  prism: (() => { const g = new THREE.CylinderGeometry(1, 1, 1, 3); g.rotateZ(Math.PI / 2); g.rotateX(-Math.PI / 2); return g.toNonIndexed(); })(),
  rock: new THREE.DodecahedronGeometry(0.5, 0),
  ico: new THREE.IcosahedronGeometry(0.5, 0),
  sph: new THREE.SphereGeometry(0.5, 8, 6).toNonIndexed(),
};
export { GEO };

export class Batch {
  constructor() { this.p = []; this.n = []; this.c = []; this.stack = [new THREE.Matrix4()]; }
  push(m) { this.stack.push(this.stack[this.stack.length - 1].clone().multiply(m)); }
  pop() { this.stack.pop(); }
  add(geo, m, color) {
    const M = this.stack[this.stack.length - 1].clone().multiply(m);
    const N = new THREE.Matrix3().getNormalMatrix(M);
    const pa = geo.attributes.position, na = geo.attributes.normal;
    _c.set(color);
    for (let i = 0; i < pa.count; i++) {
      _v.fromBufferAttribute(pa, i).applyMatrix4(M); this.p.push(_v.x, _v.y, _v.z);
      _v.fromBufferAttribute(na, i).applyMatrix3(N).normalize(); this.n.push(_v.x, _v.y, _v.z);
      this.c.push(_c.r, _c.g, _c.b);
    }
  }
  box(w, h, d, x, y, z, color, rx = 0, ry = 0, rz = 0) { this.add(GEO.box, TM(x, y, z, rx, ry, rz, w, h, d), color); }
  geo(name, sx, sy, sz, x, y, z, color, rx = 0, ry = 0, rz = 0) { this.add(GEO[name], TM(x, y, z, rx, ry, rz, sx, sy, sz), color); }
  mesh(mat = VCMAT) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, mat); m.castShadow = true; m.receiveShadow = true; return m;
  }
}

// ---------- Umgebungs-Stimmungen je Kapitel ----------
export const ENV = {
  1: { top: '#5ea7e0', hor: '#d6ebf5', fog: '#cfe3ee', near: 90, far: 420, sun: '#fff0d4', sunI: 2.7, sky: '#d0e8ff', gnd: '#55603e', hemiI: 1.15, dir: [-0.45, 0.8, 0.4] },
  2: { top: '#4b9be0', hor: '#cfe7f7', fog: '#c9e2f0', near: 100, far: 440, sun: '#ffffff', sunI: 2.9, sky: '#d6ecff', gnd: '#5a663f', hemiI: 1.15, dir: [0.2, 0.9, 0.3] },
  3: { top: '#cf7f4f', hor: '#f4cf98', fog: '#efc897', near: 80, far: 400, sun: '#ffbf7f', sunI: 2.6, sky: '#ffd9b0', gnd: '#5a4a35', hemiI: 1.0, dir: [0.7, 0.35, 0.3] },
  4: { top: '#566572', hor: '#98a3ab', fog: '#8e9aa3', near: 50, far: 300, sun: '#dfe6ee', sunI: 1.8, sky: '#aeb9c4', gnd: '#3f4840', hemiI: 1.25, dir: [-0.3, 0.85, -0.3] },
  5: { top: '#8eb3d6', hor: '#e6eef5', fog: '#dde7f0', near: 60, far: 330, sun: '#f2f6ff', sunI: 2.4, sky: '#e4efff', gnd: '#8d99a6', hemiI: 1.3, dir: [0.4, 0.6, -0.5] },
};

// ---------- Welt ----------
export class World {
  constructor(scene) {
    this.scene = scene;
    this.col = new Colliders();
    this.dyn = []; // dynamische Objekte (z. B. Tore), werden extern verwaltet
    this.t = 0;
    this.buildSky();
    this.buildTerrain();
    this.buildWater();
    this.buildVillage();
    this.buildPasture();
    this.buildCamp();
    this.buildMountain();
    this.buildIsland();
    this.buildTrees();
    this.buildClouds();
    this.buildGrass();
  }

  // Himmel mit Verlauf, Dunst am Horizont und Sonne (Version 8)
  buildSky() {
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), skyMaterial());
    this.sky.renderOrder = -1; this.sky.frustumCulled = false;
    this.scene.add(this.sky);
  }
  setSkyColors(top, hor) {
    const u = this.sky.material.uniforms; u.uTop.value.set(top); u.uHor.value.set(hor);
    if (this.water) { const w = this.water.material.uniforms; w.uSky.value.set(top); w.uHor.value.set(hor); }
  }
  setCloudColor(c) { const b = new THREE.Color(c); this.clouds.userData.mats.forEach((m, i) => m.color.copy(b).multiplyScalar([1, 0.9, 0.76][i])); }

  buildTerrain() {
    const S = 720, N = 230;
    const g = new THREE.PlaneGeometry(S, S, N, N);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) p.setY(i, heightAt(p.getX(i), p.getZ(i)));
    g.computeVertexNormals();
    const nrm = g.attributes.normal;
    const summer = new Float32Array(p.count * 3), winter = new Float32Array(p.count * 3);
    const c = new THREE.Color(), w = new THREE.Color(), snow = new THREE.Color('#eef3f7');
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), h = p.getY(i), ny = nrm.getY(i);
      const n = noise2(x * 0.08, z * 0.08) * 0.5 + 0.5, n2 = fbm(x * 0.015, z * 0.015, 2) * 0.5 + 0.5;
      const forest = smooth(-55, -85, z) * (1 - smooth(140, 170, x));
      if (h < 1.6) c.set('#cdb98a').lerp(new THREE.Color('#b39d6c'), n * 0.6);
      else {
        c.set('#6f9d40').lerp(new THREE.Color('#8fb055'), n2 * 0.7).lerp(new THREE.Color('#4f7a32'), forest * 0.75);
        c.lerp(new THREE.Color('#5a8a3a'), n * 0.25);
      }
      const pd = pathDist(x, z);
      if (pd < 3.2 && h > 1.4) c.lerp(new THREE.Color('#9b7f57'), 1 - smooth(1.8, 3.2, pd));
      const vd = Math.hypot(x, z);
      if (vd < 58) c.lerp(new THREE.Color('#8c8a55'), 0.25 * (1 - vd / 58));
      if (ny < 0.78 || h > 30) c.lerp(new THREE.Color('#7d7c76'), clamp(clamp((0.86 - ny) * 4, 0, 1) + smooth(30, 40, h) * 0.8, 0, 1));
      if (h > 46) c.lerp(snow, smooth(46, 56, h));
      summer.set([c.r, c.g, c.b], i * 3);
      // Winter
      w.copy(c);
      if (h > 1.8) w.lerp(snow, clamp(0.55 + ny * 0.35 + smooth(15, 35, h) * 0.3 - (pd < 2.5 ? 0.25 : 0), 0, 0.95));
      winter.set([w.r, w.g, w.b], i * 3);
    }
    g.setAttribute('color', new THREE.BufferAttribute(summer.slice(), 3));
    this.terrainColors = { summer, winter };
    this.terrain = new THREE.Mesh(g, detailTerrain(VCMAT));
    this.terrain.receiveShadow = true;
    this.scene.add(this.terrain);
  }
  setWinter(on) {
    const a = this.terrain.geometry.attributes.color;
    a.array.set(on ? this.terrainColors.winter : this.terrainColors.summer);
    a.needsUpdate = true;
    if (this.grass) this.grass.setVisible(!on);
  }

  // Wasser: Wellen auf der Grafikkarte, spiegelt Himmel und Sonne, Schaum am Ufer
  buildWater() {
    const g = new THREE.PlaneGeometry(1600, 1600, 80, 80); g.rotateX(-Math.PI / 2);
    this.water = new THREE.Mesh(g, waterMaterial());
    this.water.material.uniforms.tH.value = heightTexture(heightAt);
    this.water.position.y = WATER_Y - 0.2;
    this.water.frustumCulled = false;
    this.scene.add(this.water);
  }
  // Gras nur auf grünem Boden, nicht in Häusern, auf Wegen, am Strand oder am Fels
  buildGrass() {
    const cols = this.terrainColors.summer, N = 230, S = 720;
    this.grass = new Grass(this.scene, (x, z) => {
      if (x < -355 || x > 355 || z < -355 || z > 355) return null;
      const i = Math.round((x + S / 2) / S * N), j = Math.round((z + S / 2) / S * N), k = (j * (N + 1) + i) * 3;
      const r = cols[k], gr = cols[k + 1], b = cols[k + 2];
      if (!(gr > r * 1.15 && gr > b * 1.6)) return null;
      const h = heightAt(x, z);
      if (h < 1.9 || h > 34) return null;
      if (Math.abs(heightAt(x + 0.8, z) - h) + Math.abs(heightAt(x, z + 0.8) - h) > 0.9) return null;
      if (this.col.inside(x, z, 0.6)) return null;
      return [r, gr, b];
    }, heightAt);
  }
  setGrass(l) { if (this.grass) this.grass.setLevel(l); }

  buildClouds() {
    this.clouds = buildCloudGroup();
    this.scene.add(this.clouds);
  }

  // Hilfen für Gebäude
  longhouse(b, x, z, rot, L, W, o = {}) {
    const y = heightAt(x, z), wallH = o.wallH || 2.6;
    b.push(TM(x, y, z, 0, rot, 0));
    b.box(L, 0.5, W + 0.3, 0, -0.1, 0, '#6d6a62'); // Fundament
    b.box(L, wallH, W, 0, wallH / 2, 0, o.wall || '#6b4a2f');
    for (let i = -L / 2 + 1; i < L / 2; i += 2.2) b.box(0.25, wallH, 0.12, i, wallH / 2, W / 2 + 0.02, '#5a3d26');
    const r = (W + 1.8) / 1.732;
    b.add(GEO.prism, TM(0, wallH + 0.5 * r * (o.roofY || 1.3) - 0.2, 0, 0, 0, 0, L + 1.4, r * (o.roofY || 1.3), r), o.roof || '#7a5c38');
    const top = wallH + 1.5 * r * (o.roofY || 1.3) - 0.3;
    for (const sx of [-1, 1]) {
      b.box(0.2, 2.2, 0.2, sx * (L / 2 + 0.6), top + 0.4, 0.45, '#4a3020', 0.55, 0, 0);
      b.box(0.2, 2.2, 0.2, sx * (L / 2 + 0.6), top + 0.4, -0.45, '#4a3020', -0.55, 0, 0);
    }
    b.box(1.5, 2.1, 0.2, 0, 1.05, W / 2 + 0.08, '#3b2617');
    if (o.shields) {
      const cols = ['#b8322a', '#e8d8b0', '#2c5d8a', '#d7a23a', '#3d6b3a'];
      for (let i = -L / 2 + 2; i < L / 2 - 1; i += 2.4) {
        if (Math.abs(i) < 1.5) continue;
        b.geo('cyl8', 1.1, 0.12, 1.1, i, 1.7, W / 2 + 0.1, cols[Math.abs(Math.round(i * 3)) % cols.length], Math.PI / 2, 0, 0);
      }
    }
    b.pop();
    this.col.box(x, z, L / 2 + 0.3, W / 2 + 0.3, rot);
  }
  fence(b, pts, closed = false, gap = null) {
    const n = closed ? pts.length : pts.length - 1;
    for (let i = 0; i < n; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[(i + 1) % pts.length];
      const len = Math.hypot(bx - ax, bz - az), steps = Math.max(1, Math.round(len / 2));
      const rot = Math.atan2(bx - ax, bz - az);
      for (let k = 0; k <= steps; k++) {
        const t = k / steps, x = ax + (bx - ax) * t, z = az + (bz - az) * t;
        if (gap && Math.hypot(x - gap[0], z - gap[1]) < gap[2]) continue;
        const y = heightAt(x, z);
        b.box(0.22, 1.3, 0.22, x, y + 0.6, z, '#6e5238');
        if (k < steps) {
          const mx = x + (bx - ax) / steps / 2, mz = z + (bz - az) / steps / 2;
          if (gap && Math.hypot(mx - gap[0], mz - gap[1]) < gap[2]) continue;
          const my = heightAt(mx, mz);
          b.box(0.1, 0.14, len / steps, mx, my + 0.95, mz, '#80613f', 0, rot, 0);
          b.box(0.1, 0.14, len / steps, mx, my + 0.5, mz, '#80613f', 0, rot, 0);
          this.col.box(mx, mz, 0.15, len / steps / 2, rot);
        }
      }
    }
  }
  barrel(b, x, z) { const y = heightAt(x, z); b.geo('cyl8', 0.8, 1.1, 0.8, x, y + 0.55, z, '#7a5532'); b.geo('cyl8', 0.84, 0.1, 0.84, x, y + 0.85, z, '#444'); b.geo('cyl8', 0.84, 0.1, 0.84, x, y + 0.25, z, '#444'); this.col.circle(x, z, 0.45); }
  crate(b, x, z, s = 1, r = 0) { const y = heightAt(x, z); b.box(s, s, s, x, y + s / 2, z, '#8a6a42', 0, r, 0); b.box(s * 1.02, s * 0.12, s * 1.02, x, y + s * 0.85, z, '#6a4e2e', 0, r, 0); this.col.box(x, z, s / 2, s / 2, r); }
  fire(b, x, z, big = false) {
    const y = heightAt(x, z), s = big ? 1.6 : 1;
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.geo('rock', 0.6 * s, 0.4 * s, 0.6 * s, x + Math.cos(a) * 0.9 * s, y + 0.1, z + Math.sin(a) * 0.9 * s, '#6f6f6a'); }
    for (let i = 0; i < 3; i++) b.geo('cyl6', 0.18 * s, 1.4 * s, 0.18 * s, x, y + 0.2, z, '#4a3020', Math.PI / 2, (i / 3) * Math.PI, 0);
    const fl = new THREE.Group();
    const fm = new THREE.MeshBasicMaterial({ color: '#ff8a2a' }), fm2 = new THREE.MeshBasicMaterial({ color: '#ffd34d' });
    const a = new THREE.Mesh(GEO.cone6, fm); a.scale.set(0.9 * s, 1.4 * s, 0.9 * s); a.position.y = 0.75 * s;
    const c = new THREE.Mesh(GEO.cone6, fm2); c.scale.set(0.5 * s, 0.9 * s, 0.5 * s); c.position.y = 0.6 * s;
    fl.add(a, c); fl.position.set(x, y, z);
    this.scene.add(fl);
    (this.fires ||= []).push(fl);
    this.col.circle(x, z, 0.9 * s);
    return fl;
  }

  buildVillage() {
    const b = new Batch();
    this.longhouse(b, PL.hall[0], PL.hall[1], 0, 26, 11, { wallH: 4, roofY: 1.4, shields: true, wall: '#5e4029', roof: '#6b5232' });
    // Schnitzpfosten vor der Halle
    for (const sx of [-3, 3]) { const y = heightAt(sx, -27.5); b.box(0.5, 4.5, 0.5, sx, y + 2.25, -27.5, '#4a3020'); b.geo('cone4', 0.9, 1.2, 0.9, sx, y + 5, -27.5, '#3a5f3a'); }
    this.longhouse(b, -26, 24, 0, 16, 8, { roof: '#7d6040' });
    this.longhouse(b, 28, 26, 0.1, 15, 8, { roof: '#6c7a42', wall: '#704f33' });
    this.longhouse(b, -34, -24, Math.PI / 2 + 0.15, 14, 7.5, { roof: '#7d6040' });
    this.longhouse(b, 36, -22, -Math.PI / 2 - 0.1, 15, 8, { roof: '#6c7a42' });
    this.longhouse(b, -8, 48, 0.05, 12, 7, { roof: '#7d6040' });
    this.longhouse(b, 50, -4, Math.PI / 2, 11, 7, { roof: '#6c7a42', wall: '#704f33' });
    // Schmiede (offener Unterstand)
    {
      const [x, z] = PL.smith, y = heightAt(x, z);
      for (const [px, pz] of [[-3, -2.5], [3, -2.5], [-3, 2.5], [3, 2.5]]) { b.box(0.35, 3.2, 0.35, x + px, y + 1.6, z + pz, '#4a3020'); this.col.circle(x + px, z + pz, 0.3); }
      b.add(GEO.prism, TM(x, y + 3.6, z, 0, 0, 0, 7.6, 1.1, 3.8), '#6d5a3f');
      b.box(2, 1.2, 1.6, x + 1.6, y + 0.6, z - 1.4, '#5f5f5c'); // Esse
      b.box(1.4, 0.15, 1.0, x + 1.6, y + 1.25, z - 1.4, '#ff7a2a');
      b.box(0.9, 0.7, 0.4, x - 1, y + 0.35, z, '#3d3d3d'); b.box(1.2, 0.25, 0.5, x - 1, y + 0.8, z, '#2e2e2e'); // Amboss
      this.col.box(x + 1.6, z - 1.4, 1.1, 0.9); this.col.circle(x - 1, z, 0.6);
      for (let i = 0; i < 4; i++) b.box(0.08, 1.4, 0.08, x - 3.2, y + 1.2, z - 1 + i * 0.5, '#999', 0, 0, 0.15);
      const l = new THREE.PointLight('#ff8a3a', 8, 12, 1.6); l.position.set(x + 1.6, y + 2, z - 1.4); this.scene.add(l); this.forgeLight = l;
    }
    // Übungsplatz
    {
      const [x, z] = PL.yard;
      this.fence(b, [[x - 10, z - 8], [x + 10, z - 8], [x + 10, z + 8], [x - 10, z + 8]], true, [x + 10, z, 2.5]);
      for (let i = 0; i < 5; i++) b.box(0.18, 1.5, 0.18, x - 9.4, heightAt(x - 9.4, z - 6 + i * 0.4) + 0.9, z - 6 + i * 0.4, '#8a6a42', 0, 0, -0.25);
    }
    // Hühnerstall
    {
      const [x, z] = PL.pen;
      this.fence(b, [[x - 5, z - 4], [x + 5, z - 4], [x + 5, z + 4], [x - 5, z + 4]], true, [x, z - 4, 1.4]);
      const y = heightAt(x + 3, z + 2.5);
      b.box(2.4, 1.4, 1.6, x + 3, y + 0.7, z + 2.4, '#7a5532'); b.add(GEO.prism, TM(x + 3, y + 1.6, z + 2.4, 0, 0, 0, 2.8, 0.6, 1.0), '#7d6040');
      this.col.box(x + 3, z + 2.4, 1.3, 0.9);
    }
    // Brunnen
    {
      const [x, z] = PL.well, y = heightAt(x, z);
      b.geo('cyl8', 2.4, 0.9, 2.4, x, y + 0.45, z, '#77756e');
      b.geo('cyl8', 1.8, 0.1, 1.8, x, y + 0.86, z, '#1d3b4a');
      for (const s of [-1, 1]) b.box(0.2, 2.2, 0.2, x + s * 1.1, y + 1.5, z, '#5a3d26');
      b.add(GEO.prism, TM(x, y + 2.8, z, 0, Math.PI / 2, 0, 1.4, 0.5, 1.4), '#6d5a3f');
      this.col.circle(x, z, 1.35);
    }
    // Steinheben-Platz
    {
      const [x, z] = PL.stones;
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const sx = x + Math.cos(a) * 7, sz = z + Math.sin(a) * 7; b.geo('rock', 1.1, 2.6, 0.9, sx, heightAt(sx, sz) + 1.1, sz, '#8a8a83', 0, a, 0); this.col.circle(sx, sz, 0.6); }
    }
    // Steg und Boote
    {
      const [x] = PL.dock;
      let k = 0;
      for (let z = 86; z < 112; z += 1.2, k++) {
        const y = Math.max(heightAt(x, z) + 0.25, 1.1);
        b.box(3.2, 0.18, 1.1, x, y, z, '#8a6a42');
        if (k % 4 === 0) for (const s of [-1.5, 1.5]) b.box(0.3, 4, 0.3, x + s, -1, z, '#4a3020');
      }
    }
    // Deko: Fässer, Kisten, Holzstapel, Bänke vor der Halle
    for (const [x, z] of [[-18, 20], [-17, 21.5], [20, 22], [31, 7], [-6, -24], [6, -24], [44, -14], [-40, -16], [16, 48]]) this.barrel(b, x, z);
    for (const [x, z, s, r] of [[21, 7, 1, 0.3], [22, 8.4, 0.8, 0.8], [-30, 12, 1, 0.2], [12, -18, 0.9, 0.5], [6, 88, 1, 0.1], [0, 89, 0.8, 0.6]]) this.crate(b, x, z, s, r);
    for (const sx of [-6, 6]) { const y = heightAt(sx, -18); b.box(5, 0.2, 1.2, sx, y + 0.8, -18, '#7a5532'); for (const dx of [-2, 2]) b.box(0.2, 0.8, 1, sx + dx, y + 0.4, -18, '#5a3d26'); this.col.box(sx, -18, 2.6, 0.7); }
    // Palisade im Norden (Andeutung)
    for (let a = -2.6; a < -0.55; a += 0.045) {
      const x = Math.cos(a) * 66, z = Math.sin(a) * 66;
      if (Math.abs(x) < 9 && z < 0) continue; // Tor nach Norden
      const y = heightAt(x, z);
      b.geo('cyl6', 0.5, 3.4, 0.5, x, y + 1.6, z, '#6a4c30'); b.geo('cone6', 0.5, 0.7, 0.5, x, y + 3.6, z, '#5a3d26');
      this.col.circle(x, z, 0.3);
    }
    this.fire(b, 0, -16, true);
    this.villageMesh = b.mesh();
    this.scene.add(this.villageMesh);
  }

  buildPasture() {
    const b = new Batch();
    const [x, z] = PL.pasture;
    const pts = []; for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; pts.push([x + Math.cos(a) * 18, z + Math.sin(a) * 13]); }
    this.fence(b, pts, true, [x + 18, z, 3]);
    this.longhouse(b, x - 4, z + 20, 0.3, 8, 5, { roof: '#7d6040' });
    this.scene.add(b.mesh());
  }

  buildCamp() {
    const b = new Batch();
    const [cx, cz] = PL.camp;
    for (let a = 0; a < Math.PI * 2; a += 0.06) {
      const x = cx + Math.cos(a) * 26, z = cz + Math.sin(a) * 26, y = heightAt(x, z);
      if (Math.abs(a - Math.PI) < 0.16) continue;
      b.geo('cyl6', 0.6, 4.2, 0.6, x, y + 2, z, '#5d4129'); b.geo('cone6', 0.6, 0.9, 0.6, x, y + 4.5, z, '#4d3520');
      this.col.circle(x, z, 0.35);
    }
    const tents = [[cx + 12, cz - 10], [cx + 14, cz + 6], [cx + 2, cz + 15], [cx - 2, cz - 16], [cx + 18, cz - 1]];
    for (const [x, z] of tents) { const y = heightAt(x, z); b.geo('cone4', 6, 4, 6, x, y + 2, z, '#8b7a5c', 0, Math.PI / 4, 0); b.box(0.15, 4.6, 0.15, x, y + 2.3, z, '#4a3020'); this.col.circle(x, z, 2.5); }
    for (let i = 0; i < 7; i++) this.crate(b, cx + 6 + (i % 3) * 1.2, cz + 18 - Math.floor(i / 3) * 1.2, 1, i * 0.4);
    this.barrel(b, cx - 8, cz + 10); this.barrel(b, cx - 9, cz + 11.2);
    this.fire(b, cx + 3, cz, true);
    const l = new THREE.PointLight('#ff8a3a', 10, 18, 1.5); l.position.set(cx + 3, heightAt(cx + 3, cz) + 2.5, cz); this.scene.add(l);
    this.scene.add(b.mesh());
  }

  buildMountain() {
    const b = new Batch();
    const [ax, az] = PL.arena;
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * Math.PI * 2 + 0.2, x = ax + Math.cos(a) * 30, z = az + Math.sin(a) * 30;
      if (Math.abs(a - 2.4) < 0.3) continue; // Eingang Richtung Südwesten
      b.geo('rock', 2.4, 5 + (i % 3) * 1.5, 2, x, heightAt(x, z) + 2.2, z, '#77787a', 0, a, 0.1);
      this.col.circle(x, z, 1.3);
    }
    // Thron des Riesen
    { const x = ax + 8, z = az - 16, y = heightAt(x, z); b.geo('rock', 8, 6, 6, x, y + 2.5, z, '#6d7378'); this.col.circle(x, z, 3.5); }
    this.scene.add(b.mesh());
  }

  buildIsland() {
    const b = new Batch();
    const [fx, fz] = PL.fortress, y0 = 6.5, half = 22, wh = 6;
    const stone = '#6f6d68', dark = '#5c5a55';
    // Mauern mit Tor im Norden (z = fz - half)
    const seg = (x1, z1, x2, z2) => {
      const len = Math.hypot(x2 - x1, z2 - z1), rot = Math.atan2(x2 - x1, z2 - z1);
      const mx = (x1 + x2) / 2, mz = (z1 + z2) / 2;
      b.box(1.6, wh, len, mx, y0 + wh / 2 - 0.5, mz, stone, 0, rot, 0);
      for (let k = 0; k < len; k += 2) { const t = (k + 1) / len; b.box(1.8, 0.8, 1, x1 + (x2 - x1) * t, y0 + wh, z1 + (z2 - z1) * t, dark, 0, rot, 0); }
      this.col.box(mx, mz, 0.9, len / 2, rot);
    };
    seg(fx - half, fz - half, fx - 3, fz - half); seg(fx + 3, fz - half, fx + half, fz - half);
    seg(fx + half, fz - half, fx + half, fz + half); seg(fx + half, fz + half, fx - half, fz + half); seg(fx - half, fz + half, fx - half, fz - half);
    for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = fx + sx * half, z = fz + sz * half;
      b.geo('cyl8', 5, 9, 5, x, y0 + 4, z, stone); b.geo('cone8', 6, 4, 6, x, y0 + 10.5, z, '#4b3a2a'); this.col.circle(x, z, 2.6);
    }
    for (const sx of [-1, 1]) { b.geo('cyl8', 3, 8, 3, fx + sx * 4.2, y0 + 3.5, fz - half, stone); this.col.circle(fx + sx * 4.2, fz - half, 1.6); }
    this.longhouse(b, fx, fz + 12, 0, 18, 8, { wall: '#3e3329', roof: '#2f2a25', shields: true });
    this.fire(b, fx - 8, fz - 2); this.fire(b, fx + 8, fz - 2);
    // Strand-Deko
    for (let i = 0; i < 6; i++) this.crate(b, PL.beach[0] - 10 + i * 1.4, PL.beach[1] + 8 + (i % 2), 1, i);
    this.scene.add(b.mesh());
  }

  buildTrees() {
    const r = rng(4242);
    const pine = (() => {
      const parts = [[1.0, 3.2, 3.0], [0.78, 2.6, 4.6], [0.5, 2.0, 6.0]];
      const geos = parts.map(([rad, h, y]) => { const g = new THREE.ConeGeometry(rad * 1.7, h, 7); g.translate(0, y, 0); return g.toNonIndexed(); });
      return mergeGeos(geos);
    })();
    const trunk = new THREE.CylinderGeometry(0.22, 0.34, 2.4, 5); trunk.translate(0, 1.2, 0);
    const pos = [];
    const ok = (x, z, clearR = 0) => {
      const h = heightAt(x, z);
      if (h < 2 || h > 44) return false;
      if (Math.hypot(x, z) < 70) return false;
      if (pathDist(x, z) < 5) return false;
      for (const [px, pz, rr] of [[...PL.pasture, 26], [...PL.camp, 38], [...PL.arena, 40], [...PL.boar, 18], [...PL.bear, 16], [...PL.pass, 14], [...PL.rune1, 8], [...PL.rune2, 8], [...PL.rune3, 8], [...PL.fortress, 34], [...PL.beach, 22], [...PL.campGate, 12]])
        if (Math.hypot(x - px, z - pz) < rr) return false;
      return true;
    };
    for (let i = 0; i < 9000 && pos.length < 2300; i++) {
      const x = (r() - 0.5) * 660, z = (r() - 0.5) * 660;
      const forest = smooth(-50, -90, z) * (1 - smooth(150, 190, x));
      const dens = 0.08 + forest * 0.9 + (Math.abs(x) > 250 ? 0.5 : 0) + (Math.hypot(x - PL.island[0], z - PL.island[1]) < 70 ? 0.35 : 0);
      if (r() > dens) continue;
      if (!ok(x, z)) continue;
      pos.push([x, heightAt(x, z) - 0.2, z, 0.75 + r() * 0.7, r() * 6.28]);
    }
    const fol = new THREE.InstancedMesh(pine, new THREE.MeshLambertMaterial({ flatShading: true }), pos.length);
    const tr = new THREE.InstancedMesh(trunk, new THREE.MeshLambertMaterial({ color: '#5a3f28', flatShading: true }), pos.length);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    pos.forEach(([x, y, z, s, a], i) => {
      m.compose(_v.set(x, y, z), _q.setFromEuler(_e.set(0, a, 0)), _s.set(s, s * (0.9 + (i % 5) * 0.06), s));
      fol.setMatrixAt(i, m); tr.setMatrixAt(i, m);
      c.set('#2f5e34').lerp(new THREE.Color('#4c7a3a'), (i * 0.618) % 1); fol.setColorAt(i, c);
      this.col.circle(x, z, 0.45 * s);
    });
    fol.castShadow = tr.castShadow = true; fol.receiveShadow = true;
    this.scene.add(fol, tr);
    this.pineMesh = fol;
    this.treeCount = pos.length;
    // Felsen
    const rocks = [];
    for (let i = 0; i < 3000 && rocks.length < 420; i++) {
      const x = (r() - 0.5) * 640, z = (r() - 0.5) * 640;
      if (!ok(x, z) && !(heightAt(x, z) > 20 && heightAt(x, z) < 60 && Math.hypot(x - PL.arena[0], z - PL.arena[1]) > 40 && pathDist(x, z) > 5)) continue;
      if (r() > 0.5) continue;
      rocks.push([x, z, 0.6 + r() * 2.2, r() * 6]);
    }
    const rm = new THREE.InstancedMesh(GEO.rock, new THREE.MeshLambertMaterial({ flatShading: true }), rocks.length);
    rocks.forEach(([x, z, s, a], i) => {
      m.compose(_v.set(x, heightAt(x, z) + s * 0.15, z), _q.setFromEuler(_e.set(a, a * 2, 0)), _s.set(s * 1.3, s, s * 1.1));
      rm.setMatrixAt(i, m); c.set('#7f7e79').lerp(new THREE.Color('#9a988f'), (i * 0.37) % 1); rm.setColorAt(i, c);
      if (s > 0.9) this.col.circle(x, z, s * 0.55);
    });
    rm.castShadow = rm.receiveShadow = true; this.scene.add(rm);
    // Büsche
    const bush = [];
    for (let i = 0; i < 4000 && bush.length < 700; i++) {
      const x = (r() - 0.5) * 600, z = (r() - 0.5) * 600, h = heightAt(x, z);
      if (h < 2 || h > 30 || pathDist(x, z) < 3 || Math.hypot(x, z) < 50) continue;
      bush.push([x, h, z, 0.6 + r() * 0.9]);
    }
    const bm = new THREE.InstancedMesh(GEO.ico, new THREE.MeshLambertMaterial({ flatShading: true }), bush.length);
    bush.forEach(([x, y, z, s], i) => { m.compose(_v.set(x, y + s * 0.3, z), _q.identity(), _s.set(s * 1.4, s, s * 1.4)); bm.setMatrixAt(i, m); c.set('#3f6e2f').lerp(new THREE.Color('#5f8f3a'), (i * 0.71) % 1); bm.setColorAt(i, c); });
    bm.castShadow = true; this.scene.add(bm);
    this.bushMesh = bm;
  }

  setWinterTrees(on) {
    const c = new THREE.Color();
    for (let i = 0; i < this.pineMesh.count; i++) {
      c.set('#2f5e34').lerp(new THREE.Color('#4c7a3a'), (i * 0.618) % 1);
      if (on) c.lerp(new THREE.Color('#dfe8ee'), 0.45);
      this.pineMesh.setColorAt(i, c);
    }
    this.pineMesh.instanceColor.needsUpdate = true;
    for (let i = 0; i < this.bushMesh.count; i++) {
      c.set('#3f6e2f').lerp(new THREE.Color('#5f8f3a'), (i * 0.71) % 1);
      if (on) c.lerp(new THREE.Color('#e8eef2'), 0.6);
      this.bushMesh.setColorAt(i, c);
    }
    this.bushMesh.instanceColor.needsUpdate = true;
  }

  // freier Platz? (für Bewegung): Wasser blockiert
  walkable(x, z) {
    if (x < -315 || x > 315 || z < -315 || z > 330) return false;
    return heightAt(x, z) > -0.7;
  }

  update(dt, camPos, sunDir, sunCol, playerPos) {
    this.t += dt;
    this.sky.position.copy(camPos);
    if (sunDir) { this.sky.material.uniforms.uSun.value.copy(sunDir); this.water.material.uniforms.uSun.value.copy(sunDir); }
    if (sunCol) { this.sky.material.uniforms.uSunCol.value.copy(sunCol); this.water.material.uniforms.uSunCol.value.copy(sunCol); }
    if (this.grass) this.grass.update(dt, camPos, playerPos);
    this.clouds.position.set(camPos.x * 0.6, 0, camPos.z * 0.6);
    this.clouds.children.forEach((c, i) => { c.position.x += dt * (1.5 + (i % 3)); if (c.position.x > 480) c.position.x = -480; });
    // Wellen laufen im Shader
    const t = this.t;
    this.water.material.uniforms.uT.value = t;
    this.water.position.x = Math.round(camPos.x / 26) * 26; this.water.position.z = Math.round(camPos.z / 26) * 26;
    if (this.fires) for (const f of this.fires) { const s = 1 + Math.sin(t * 13 + f.position.x) * 0.08 + Math.sin(t * 7.3) * 0.05; f.scale.set(1, s, 1); }
    if (this.forgeLight) this.forgeLight.intensity = 7 + Math.sin(t * 9) * 1.5;
  }
}

export function mergeGeos(geos) {
  let n = 0; for (const g of geos) n += g.attributes.position.count;
  const p = new Float32Array(n * 3), nr = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) { p.set(g.attributes.position.array, o * 3); nr.set(g.attributes.normal.array, o * 3); o += g.attributes.position.count; }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(p, 3));
  out.setAttribute('normal', new THREE.BufferAttribute(nr, 3));
  out.computeBoundingSphere();
  return out;
}
