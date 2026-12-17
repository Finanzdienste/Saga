// Effekte: Partikel, Schwung-Bögen, Warnkreise, Schadenszahlen, Schnee
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _v = new THREE.Vector3(), _s = new THREE.Vector3(), _c = new THREE.Color();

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
    this.shake = 0;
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
  }
}
