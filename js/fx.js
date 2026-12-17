// Effekte: Partikel, Funken, Schwungspuren, Trefferblitze, Druckwellen, Warnkreise, Schadenszahlen, Schnee
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();
const _Z = new THREE.Vector3(0, 0, 1), _d = new THREE.Vector3();

// Stern für den Trefferblitz, einmal auf eine Leinwand gemalt
function starTexture() {
  const S = 64, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d');
  const g = x.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,0.85)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.beginPath(); x.arc(S / 2, S / 2, S / 2, 0, 7); x.fill();
  x.fillStyle = '#fff';
  for (let i = 0; i < 4; i++) {
    x.save(); x.translate(S / 2, S / 2); x.rotate(i * Math.PI / 2 + (i % 2) * 0.2);
    x.beginPath(); x.moveTo(0, -3); x.lineTo(S / 2, 0); x.lineTo(0, 3); x.fill(); x.restore();
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// Schwungspur: Band zwischen Klingenspitze und Klingenmitte, das rasch verblasst
class Trail {
  constructor(fx, color, life) {
    this.fx = fx; this.life = life; this.s = []; this.open = true; this.idle = 0;
    this.color = new THREE.Color(color);
    const M = this.M = 56;
    this.pos = new Float32Array(M * 6); this.col = new Float32Array(M * 8);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4).setUsage(THREE.DynamicDrawUsage));
    const idx = []; for (let i = 0; i < M - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    g.setIndex(idx); g.setDrawRange(0, 0);
    this.mesh = new THREE.Mesh(g, fx.trailMat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 3;
    fx.scene.add(this.mesh);
  }
  add(tip, base) {
    const l = this.s[this.s.length - 1];
    if (l && l.t.distanceToSquared(tip) < 1e-5) { this.idle = 0; return; }
    this.s.push({ t: tip.clone(), b: base.clone(), age: 0 }); this.idle = 0;
    if (this.s.length > 16) this.s.shift();
  }
  end() { this.open = false; }
  update(dt) {
    this.idle += dt; if (this.idle > 0.35) this.open = false;
    for (const p of this.s) p.age += dt;
    while (this.s.length && this.s[0].age > this.life) this.s.shift();
    const n = this.s.length;
    if (n < 2) { this.mesh.geometry.setDrawRange(0, 0); return this.open || n > 0; }
    // Catmull-Rom zwischen den Stützpunkten, damit der Bogen rund wird
    const SUB = Math.max(1, Math.min(4, Math.floor((this.M - 1) / (n - 1))));
    let k = 0; const P = this.pos, C = this.col, c = this.color;
    const cr = (a, b, d, e, u, key, out) => {
      const u2 = u * u, u3 = u2 * u;
      for (const ax of ['x', 'y', 'z']) {
        const p0 = a[key][ax], p1 = b[key][ax], p2 = d[key][ax], p3 = e[key][ax];
        out[ax] = 0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 + (-p0 + 3 * p1 - 3 * p2 + p3) * u3);
      }
      return out;
    };
    const o1 = {}, o2 = {};
    for (let i = 0; i < n - 1 && k < this.M; i++) {
      const a = this.s[Math.max(0, i - 1)], b = this.s[i], d = this.s[i + 1], e = this.s[Math.min(n - 1, i + 2)];
      const steps = i === n - 2 ? SUB + 1 : SUB;
      for (let j = 0; j < steps && k < this.M; j++) {
        const u = j / SUB;
        cr(a, b, d, e, u, 't', o1); cr(a, b, d, e, u, 'b', o2);
        const age = b.age + (d.age - b.age) * u, f = Math.max(0, 1 - age / this.life);
        const head = (i + u) / (n - 1);
        const al = f * f * (0.25 + 0.75 * head);
        P[k * 6] = o1.x; P[k * 6 + 1] = o1.y; P[k * 6 + 2] = o1.z;
        P[k * 6 + 3] = o2.x; P[k * 6 + 4] = o2.y; P[k * 6 + 5] = o2.z;
        C.set([c.r, c.g, c.b, al * 0.85, c.r, c.g, c.b, 0], k * 8);
        k++;
      }
    }
    const g = this.mesh.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    g.setDrawRange(0, Math.max(0, (k - 1) * 6));
    return true;
  }
  dispose() { this.fx.scene.remove(this.mesh); this.mesh.geometry.dispose(); }
}


export class FX {
  constructor(scene, camera, layer) {
    this.scene = scene; this.camera = camera; this.layer = layer;
    // Partikel
    this.N = 500;
    this.pm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff' }), this.N);
    this.pm.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.pm.frustumCulled = false;
    this.parts = [];
    for (let i = 0; i < this.N; i++) { this.parts.push({ life: 0 }); this.pm.setColorAt(i, _c.set('#fff')); }
    this.scene.add(this.pm);
    this.pi = 0;
    // Bögen
    this.arcs = [];
    this.arcGeo = new THREE.RingGeometry(0.55, 1, 20, 1, 0, Math.PI * 0.9);
    // Warnkreise
    this.rings = [];
    this.ringGeo = new THREE.CircleGeometry(1, 32); this.ringGeo.rotateX(-Math.PI / 2);
    this.ringEdge = new THREE.RingGeometry(0.94, 1, 40); this.ringEdge.rotateX(-Math.PI / 2);
    // Zahlen
    this.nums = [];
    // Schnee
    this.snow = null;
    this.shake = 0; this.kick = 0; this.ts = 1;
    // Funken: gestreckte Splitter, die in Flugrichtung zeigen
    this.NS = 200;
    this.sm = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: '#ffffff', toneMapped: false }), this.NS);
    this.sm.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.sm.frustumCulled = false;
    this.sparksL = []; for (let i = 0; i < this.NS; i++) { this.sparksL.push({ life: 0 }); this.sm.setColorAt(i, _c.set('#fff')); }
    this.scene.add(this.sm); this.si = 0;
    // Schwungspuren
    this.trails = [];
    this.trailMat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    // Trefferblitze (wiederverwendet)
    const tex = starTexture();
    this.flashes = [];
    for (let i = 0; i < 10; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, toneMapped: false }));
      sp.visible = false; sp.renderOrder = 5; this.scene.add(sp);
      this.flashes.push({ sp, life: 0, max: 1, size: 1 });
    }
    this.fi = 0;
    // Druckwellen am Boden
    this.shocks = [];
  }
  // Schwungspur anlegen; der Aufrufer füttert sie mit add(spitze, mitte) und beendet sie mit end()
  trail(color = '#ffffff', life = 0.16) { const t = new Trail(this, color, life); this.trails.push(t); return t; }
  // heller Stern am Trefferpunkt
  impact(pos, color = '#ffffff', size = 1) {
    const f = this.flashes[this.fi = (this.fi + 1) % this.flashes.length];
    f.sp.position.copy(pos); f.sp.material.color.set(color); f.sp.material.rotation = Math.random() * 6.28;
    f.life = f.max = 0.12; f.size = size; f.sp.visible = true; f.sp.scale.setScalar(size * 0.28);
  }
  // Funken, optional in eine Richtung (z. B. weg von der Waffe)
  sparks(pos, color = '#ffe2a0', n = 10, speed = 7, dir = null) {
    for (let k = 0; k < n; k++) {
      const i = this.si = (this.si + 1) % this.NS, p = this.sparksL[i];
      p.life = p.max = 0.18 + Math.random() * 0.22;
      p.x = pos.x; p.y = pos.y; p.z = pos.z;
      _d.set(Math.random() - 0.5, Math.random() * 0.9 - 0.2, Math.random() - 0.5).normalize();
      if (dir) _d.addScaledVector(dir, 1.3).normalize();
      const s = speed * (0.5 + Math.random() * 0.8);
      p.vx = _d.x * s; p.vy = _d.y * s + 1.5; p.vz = _d.z * s; p.w = 0.025 + Math.random() * 0.02;
      this.sm.setColorAt(i, _c.set(color));
    }
    this.sm.instanceColor.needsUpdate = true;
  }
  // flacher Ring, der sich über den Boden ausbreitet
  shock(x, y, z, r = 2, color = '#ffffff', life = 0.4) {
    const m = new THREE.Mesh(this.ringEdge, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7, depthWrite: false, toneMapped: false }));
    m.position.set(x, y + 0.1, z); m.scale.setScalar(r * 0.2);
    this.scene.add(m); this.shocks.push({ m, r, t: 0, life });
  }
  burst(pos, color, n = 12, speed = 4, size = 0.09, life = 0.6, up = 2, grav = 9) {
    for (let k = 0; k < n; k++) {
      const i = this.pi = (this.pi + 1) % this.N, p = this.parts[i];
      p.life = p.max = life * (0.6 + Math.random() * 0.6);
      p.x = pos.x; p.y = pos.y; p.z = pos.z;
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      p.vx = Math.cos(a) * s; p.vz = Math.sin(a) * s; p.vy = up * (0.5 + Math.random());
      p.size = size * (0.6 + Math.random() * 0.8); p.g = grav; p.rot = Math.random() * 6;
      this.pm.setColorAt(i, _c.set(color));
    }
    this.pm.instanceColor.needsUpdate = true;
  }
  sparkle(pos, color = '#ffd34d', n = 16) { this.burst(pos, color, n, 1.5, 0.07, 1.2, 3, -1); }
  dust(pos, n = 10, color = '#b9a888') { this.burst(pos, color, n, 3, 0.16, 0.7, 0.6, 2); }
  arc(pos, yaw, scale, color = '#ffffff', vertical = false, dir = 1, tilt = 0) {
    const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.75, side: THREE.DoubleSide, depthWrite: false });
    const m = new THREE.Mesh(this.arcGeo, mat);
    m.position.copy(pos);
    m.rotation.order = 'YXZ';
    if (vertical) m.rotation.set(0, yaw - Math.PI / 2, 0);
    else m.rotation.set(-Math.PI / 2 + tilt * dir, yaw + Math.PI, 0);
    m.scale.setScalar(scale);
    this.scene.add(m);
    this.arcs.push({ m, life: 0.2, max: 0.2 });
  }
  ring(x, y, z, r, time, color = '#ff3a2a') {
    const g = new THREE.Group();
    const fill = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.25, depthWrite: false }));
    const edge = new THREE.Mesh(this.ringEdge, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.8, depthWrite: false }));
    g.add(fill, edge); g.position.set(x, y + 0.08, z); g.scale.setScalar(r);
    fill.scale.setScalar(0.01);
    this.scene.add(g);
    const o = { g, fill, edge, t: 0, time, done: false };
    this.rings.push(o); return o;
  }
  number(pos, text, cls = '') {
    const el = document.createElement('div');
    el.className = 'num ' + cls; el.textContent = text;
    this.layer.appendChild(el);
    this.nums.push({ el, pos: pos.clone(), t: 0, dx: (Math.random() - 0.5) * 30 });
  }
  setSnow(on) {
    if (on && !this.snow) {
      const n = 2500, p = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { p[i * 3] = (Math.random() - 0.5) * 80; p[i * 3 + 1] = Math.random() * 40; p[i * 3 + 2] = (Math.random() - 0.5) * 80; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
      this.snow = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 0.09, transparent: true, opacity: 0.9, depthWrite: false }));
      this.snow.frustumCulled = false;
      this.scene.add(this.snow);
    } else if (!on && this.snow) { this.scene.remove(this.snow); this.snow.geometry.dispose(); this.snow = null; }
  }
  update(dt, camPos) {
    for (let i = 0; i < this.N; i++) {
      const p = this.parts[i];
      if (p.life <= 0) { if (p.was) { _m.makeScale(0, 0, 0); this.pm.setMatrixAt(i, _m); p.was = false; } continue; }
      p.was = true;
      p.life -= dt; p.vy -= p.g * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += dt * 5;
      const k = Math.max(0, p.life / p.max), s = p.size * (0.3 + k * 0.7);
      _m.compose(_v.set(p.x, p.y, p.z), _q.setFromAxisAngle(_s.set(0.3, 1, 0.2).normalize(), p.rot), _s.set(s, s, s));
      this.pm.setMatrixAt(i, _m);
    }
    this.pm.instanceMatrix.needsUpdate = true;
    for (let i = this.arcs.length - 1; i >= 0; i--) {
      const a = this.arcs[i]; a.life -= dt;
      a.m.material.opacity = Math.max(0, a.life / a.max) * 0.75;
      a.m.scale.multiplyScalar(1 + dt * 1.5);
      if (a.life <= 0) { this.scene.remove(a.m); a.m.material.dispose(); this.arcs.splice(i, 1); }
    }
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i]; r.t += dt;
      const k = Math.min(1, r.t / r.time);
      r.fill.scale.setScalar(Math.max(0.01, k));
      r.edge.material.opacity = 0.5 + Math.sin(r.t * 20) * 0.3;
      if (r.done || r.t > r.time + 0.15) { this.scene.remove(r.g); r.fill.material.dispose(); r.edge.material.dispose(); this.rings.splice(i, 1); }
    }
    // Funken
    for (let i = 0; i < this.NS; i++) {
      const p = this.sparksL[i];
      if (p.life <= 0) { if (p.was) { _m.makeScale(0, 0, 0); this.sm.setMatrixAt(i, _m); p.was = false; } continue; }
      p.was = true; p.life -= dt; p.vy -= 14 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      const k = Math.max(0, p.life / p.max), sp = Math.hypot(p.vx, p.vy, p.vz) || 1;
      _q.setFromUnitVectors(_Z, _d.set(p.vx / sp, p.vy / sp, p.vz / sp));
      _m.compose(_v.set(p.x, p.y, p.z), _q, _s.set(p.w * k, p.w * k, 0.04 + sp * 0.03 * k));
      this.sm.setMatrixAt(i, _m);
    }
    this.sm.instanceMatrix.needsUpdate = true;
    // Schwungspuren altern mit der Spielzeit (stehen beim Trefferstopp still)
    for (let i = this.trails.length - 1; i >= 0; i--) { const t = this.trails[i]; if (!t.update(dt * this.ts) && !t.open) { t.dispose(); this.trails.splice(i, 1); } }
    for (const f of this.flashes) {
      if (f.life <= 0) { if (f.sp.visible) f.sp.visible = false; continue; }
      f.life -= dt; const k = Math.max(0, f.life / f.max);
      f.sp.scale.setScalar(f.size * (0.28 + (1 - k) * 0.42)); f.sp.material.opacity = Math.min(0.85, k * 1.4);
    }
    for (let i = this.shocks.length - 1; i >= 0; i--) {
      const s = this.shocks[i]; s.t += dt; const k = s.t / s.life;
      s.m.scale.setScalar(s.r * (0.2 + 0.8 * (1 - (1 - k) * (1 - k)))); s.m.material.opacity = 0.7 * (1 - k);
      if (k >= 1) { this.scene.remove(s.m); s.m.material.dispose(); this.shocks.splice(i, 1); }
    }
    const w = innerWidth, h = innerHeight;
    for (let i = this.nums.length - 1; i >= 0; i--) {
      const n = this.nums[i]; n.t += dt;
      _v.copy(n.pos); _v.y += n.t * 1.2; _v.project(this.camera);
      if (_v.z > 1 || n.t > 0.9) { n.el.remove(); this.nums.splice(i, 1); continue; }
      n.el.style.transform = `translate(${(_v.x * 0.5 + 0.5) * w + n.dx * n.t}px, ${(-_v.y * 0.5 + 0.5) * h}px) translate(-50%,-50%) scale(${1 + Math.max(0, 0.25 - n.t) * 2})`;
      n.el.style.opacity = String(Math.min(1, (0.9 - n.t) * 4));
    }
    if (this.snow) {
      const p = this.snow.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        let y = p.array[i * 3 + 1] - dt * 3; if (y < 0) y += 40;
        p.array[i * 3 + 1] = y; p.array[i * 3] += Math.sin(y * 0.5 + i) * dt * 0.5;
      }
      p.needsUpdate = true;
      this.snow.position.set(camPos.x, camPos.y - 15, camPos.z);
    }
    this.shake = Math.max(0, this.shake - dt * 3);
    this.kick = Math.max(0, this.kick - dt * 4);
  }
}
