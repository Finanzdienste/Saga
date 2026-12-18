// Natur für den Grafik-Sprung (Version 8): Himmel mit Sonne, weiche Wolken,
// Wasser mit Spiegelung von Himmel und Sonne, Schaum am Ufer, wogendes Gras,
// feine Bodenstruktur. Alles im Code erzeugt, nichts wird nachgeladen.
import * as THREE from 'three';
import { rng, clamp } from './util.js';

const OUT = `
  #include <tonemapping_fragment>
  #include <colorspace_fragment>`;

// ---------- Himmel ----------
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color('#5ea7e0') }, uHor: { value: new THREE.Color('#d6ebf5') },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff0d4') }, uSunK: { value: 1 },
    },
    vertexShader: `varying vec3 vDir;
      void main() { vDir = position; vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position = p.xyww; }`,
    fragmentShader: `uniform vec3 uTop, uHor, uSun, uSunCol; uniform float uSunK; varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float y = d.y;
        vec3 c = mix(uHor, uTop, pow(clamp(y * 1.5, 0.0, 1.0), 0.75));
        if (y < 0.0) c = uHor * 0.92;
        float cs = max(dot(d, normalize(uSun)), 0.0);
        // Dunst am Horizont, zur Sonne hin wärmer
        c += uSunCol * pow(cs, 4.0) * 0.16 * (1.0 - clamp(abs(y) * 2.0, 0.0, 1.0)) * uSunK;
        // Sonnenschein: weiter Hof, enger Hof, Scheibe (über 1 → leuchtet)
        c += uSunCol * (pow(cs, 90.0) * 0.55 + pow(cs, 900.0) * 1.6) * uSunK;
        c += uSunCol * smoothstep(0.99955, 0.9998, cs) * 7.0 * uSunK;
        gl_FragColor = vec4(c, 1.0);${OUT}
      }`,
    side: THREE.BackSide, depthWrite: false, fog: false,
  });
}

// ---------- Wolken: weiche Ballen aus vielen Sprites ----------
function puffTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S;
  const x = cv.getContext('2d'), r = rng(9);
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = Math.pow(r(), 0.7) * S * 0.22;
    const cx = S / 2 + Math.cos(a) * d, cy = S / 2 + Math.sin(a) * d * 0.7, rad = S * (0.12 + r() * 0.16);
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, rad);
    g.addColorStop(0, 'rgba(255,255,255,0.5)'); g.addColorStop(0.6, 'rgba(255,255,255,0.22)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export function buildCloudGroup() {
  const group = new THREE.Group(), r = rng(77), map = puffTexture();
  // drei Töne: oben hell (Sonne), Mitte, unten grauer (Schatten im Ballen)
  const mats = [1, 0.9, 0.76].map((k) => new THREE.SpriteMaterial({ map, color: new THREE.Color(k, k, k * 1.02), transparent: true, depthWrite: false, fog: false, opacity: 0.95 }));
  for (let i = 0; i < 26; i++) {
    const cl = new THREE.Group();
    const n = 5 + Math.floor(r() * 5), w = 50 + r() * 60;
    for (let k = 0; k < n; k++) {
      const lay = k < n * 0.35 ? 2 : k < n * 0.7 ? 1 : 0;
      const sp = new THREE.Sprite(mats[lay]);
      const s = 34 + r() * 30 - lay * 4;
      sp.scale.set(s * 1.5, s, 1);
      sp.position.set((r() - 0.5) * w, (2 - lay) * 7 + r() * 5, (r() - 0.5) * w * 0.5);
      cl.add(sp);
    }
    cl.position.set((r() - 0.5) * 900, 160 + r() * 60, (r() - 0.5) * 900);
    group.add(cl);
  }
  group.userData.mats = mats;
  return group;
}

// ---------- Höhenkarte für Wasser (Tiefe, Ufer-Schaum) ----------
export function heightTexture(heightAt, size = 720, N = 256) {
  const data = new Uint16Array(N * N);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = -size / 2 + (i + 0.5) / N * size, z = -size / 2 + (j + 0.5) / N * size;
    data[j * N + i] = THREE.DataUtils.toHalfFloat(clamp(heightAt(x, z), -30, 80));
  }
  const t = new THREE.DataTexture(data, N, N, THREE.RedFormat, THREE.HalfFloatType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true;
  return t;
}

// ---------- Wasser ----------
export function waterMaterial(hTex, size = 720) {
  return new THREE.ShaderMaterial({
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {
      uT: { value: 0 }, tH: { value: null }, uHB: { value: new THREE.Vector3(-size / 2, -size / 2, 1 / size) },
      uDeep: { value: new THREE.Color('#14485e') }, uShallow: { value: new THREE.Color('#3f9aa6') },
      uSky: { value: new THREE.Color('#5ea7e0') }, uHor: { value: new THREE.Color('#d6ebf5') },
      uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color('#fff0d4') }, uFoam: { value: new THREE.Color('#f4f8f6') },
    }]),
    vertexShader: `uniform float uT; varying vec3 vW;
      #include <fog_pars_vertex>
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.0);
        w.y += sin(w.x * 0.05 + uT * 1.1) * 0.18 + cos(w.z * 0.07 + uT * 0.8) * 0.18 + sin((w.x + w.z) * 0.13 + uT * 1.7) * 0.06;
        vW = w.xyz;
        vec4 mvPosition = viewMatrix * w;
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform float uT; uniform sampler2D tH; uniform vec3 uHB, uDeep, uShallow, uSky, uHor, uSun, uSunCol, uFoam; varying vec3 vW;
      #include <fog_pars_fragment>
      void main() {
        vec2 p = vW.xz;
        // Neigung der großen Wellen + feine Kräusel (für Glitzern)
        float dx = cos(p.x * 0.05 + uT * 1.1) * 0.009 + cos((p.x + p.y) * 0.13 + uT * 1.7) * 0.0078;
        float dz = -sin(p.y * 0.07 + uT * 0.8) * 0.0126 + cos((p.x + p.y) * 0.13 + uT * 1.7) * 0.0078;
        // Kräusel nur in der Nähe (weiter weg würden sie flimmern und Muster bilden)
        float dist = length(cameraPosition - vW);
        float near = 1.0 - smoothstep(12.0, 70.0, dist);
        vec2 rp = vec2(sin(p.x * 0.83 + p.y * 0.47 + uT * 2.3) + sin(-p.x * 0.51 + p.y * 1.27 + uT * 1.9),
                       cos(p.x * 0.69 - p.y * 0.87 + uT * 2.7) + sin(p.x * 1.13 + p.y * 0.61 - uT * 2.1)) * 0.03 * near
                + vec2(sin(p.x * 3.1 + p.y * 1.7 + uT * 4.1), cos(p.x * 2.3 - p.y * 3.3 + uT * 3.7)) * 0.012 * near * near;
        float far = smoothstep(30.0, 160.0, dist);
        vec3 n = normalize(vec3((-dx + rp.x) * (1.0 - far * 0.7), 1.0, (-dz + rp.y) * (1.0 - far * 0.7)));
        vec3 v = normalize(cameraPosition - vW);
        float fr = 0.03 + 0.97 * pow(1.0 - max(dot(n, v), 0.0), 5.0);
        vec3 rf = reflect(-v, n);
        vec3 sky = mix(uHor, uSky, 0.45 + 0.55 * clamp(rf.y * 2.0, 0.0, 1.0));
        vec2 uv = (p - uHB.xy) * uHB.z;
        float th = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? texture2D(tH, uv).r : -30.0;
        float depth = vW.y - th;
        vec3 sun = normalize(uSun);
        float lit = 0.55 + 0.45 * max(sun.y, 0.0);
        vec3 col = mix(uShallow, uDeep, smoothstep(0.3, 7.0, depth)) * lit;
        col = mix(col, sky, fr * 0.65);
        float s = max(dot(rf, sun), 0.0);
        col += uSunCol * (pow(s, 220.0) * 5.0 + pow(s, 28.0) * 0.18);
        // Schaum: Brandung am Ufer, wandert mit den Wellen
        float sh = 1.0 - smoothstep(0.0, 0.9, depth);
        float foam = sh * smoothstep(0.35, 0.8, 0.5 + 0.5 * sin(depth * 9.0 - uT * 2.2 + sin(p.x * 0.4 + p.y * 0.3) * 2.0));
        foam = max(foam, (1.0 - smoothstep(0.0, 0.25, depth)) * 0.9);
        col = mix(col, uFoam * lit * 1.1, clamp(foam, 0.0, 1.0) * 0.85);
        float a = mix(0.5, 0.94, smoothstep(0.0, 2.2, depth));
        gl_FragColor = vec4(col, max(a, foam * 0.9));${OUT}
        #include <fog_fragment>
      }`,
    transparent: true, depthWrite: false, fog: true,
  });
}

// ---------- Bodenstruktur: feines Rauschen auf dem Gelände ----------
export function detailTerrain(mat) {
  const m = mat.clone();
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWp;
      float hsh(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hsh(i), hsh(i + vec2(1, 0)), f.x), mix(hsh(i + vec2(0, 1)), hsh(i + vec2(1, 1)), f.x), f.y); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      float nd = vn(vWp.xz * 0.45) * 0.6 + vn(vWp.xz * 2.3) * 0.4;
      diffuseColor.rgb *= 0.9 + nd * 0.2;`);
  };
  m.customProgramCacheKey = () => 'boden1';
  return m;
}

// ---------- Gras: Büschel in Feldern um die Kamera, wiegt im Wind ----------
const TUFT = (() => {
  // vier gekreuzte, spitze Halme, jeder vorn und hinten (damit beide Seiten hell sind);
  // Normalen zeigen nach oben, damit das Gras wie der Boden beleuchtet wird
  const pos = [];
  for (let k = 0; k < 4; k++) {
    const a = k * 1.57 + 0.4 + (k % 2) * 0.3, ca = Math.cos(a), sa = Math.sin(a), w = 0.07 + (k % 2) * 0.03, lean = 0.18 + (k % 3) * 0.08;
    const off = (k - 1.5) * 0.06, hh = 1 - (k % 2) * 0.3;
    const tri = [[-w, 0], [w, 0], [0, hh]].map(([sx, y]) => [ca * sx + sa * lean * y + off * sa, y, sa * sx - ca * lean * y - off * ca]);
    pos.push(...tri[0], ...tri[1], ...tri[2], ...tri[1], ...tri[0], ...tri[2]);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('tip', new THREE.Float32BufferAttribute(pos.filter((_, i) => i % 3 === 1), 1));
  return g;
})();

export class Grass {
  // ok(x, z) → Bodenfarbe [r,g,b] oder null (kein Gras), hAt(x, z) → Höhe
  constructor(scene, ok, hAt) {
    this.scene = scene; this.ok = ok; this.hAt = hAt;
    this.cell = 16; this.cache = new Map(); this.level = 2; this.on = true;
    this.uni = { uT: { value: 0 }, uP: { value: new THREE.Vector3() }, uWind: { value: 1 } };
    this.mat = new THREE.MeshLambertMaterial({ vertexColors: true });
    this.mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.uni);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT, uWind; uniform vec3 uP; attribute float tip;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float ph = position.x * 0.21 + position.z * 0.17;
          float sw = (sin(uT * 1.9 + ph) * 0.6 + sin(uT * 3.3 + ph * 1.7) * 0.25 + sin(uT * 0.7 + position.x * 0.03) * 0.5) * uWind;
          transformed.x += sw * 0.09 * tip; transformed.z += sw * 0.05 * tip;
          vec2 dp = position.xz - uP.xz; float dd = length(dp);
          float push = (1.0 - smoothstep(0.3, 1.3, dd)) * tip * step(abs(position.y - uP.y), 2.5);
          transformed.xz += normalize(dp + 1e-4) * push * 0.25; transformed.y -= push * 0.15;`);
    };
    this.mat.customProgramCacheKey = () => 'gras1';
    this.group = new THREE.Group(); scene.add(this.group);
  }
  setLevel(l) { this.level = l; this.on = l > 0; this.group.visible = this.on; if (!this.on) return; this.radius = l >= 2 ? 46 : 30; this.dens = l >= 2 ? 2.2 : 1.2; for (const m of this.cache.values()) this.disposeChunk(m); this.cache.clear(); }
  setVisible(v) { this.hidden = !v; this.group.visible = this.on && v; }
  disposeChunk(m) { this.group.remove(m); m.geometry.dispose(); }
  build(ci, cj) {
    const S = this.cell, r = rng(ci * 92821 + cj * 68917 + 7), n = Math.round(S * S * this.dens);
    const pos = [], nor = [], col = [], tip = [];
    const tp = TUFT.attributes.position.array, ta = TUFT.attributes.tip.array;
    for (let k = 0; k < n; k++) {
      const x = (ci + r()) * S, z = (cj + r()) * S;
      const c = this.ok(x, z); if (!c) continue;
      const y = this.hAt(x, z) - 0.04, s = 0.22 + r() * 0.3, rot = r() * 6.28, cr = Math.cos(rot), sr = Math.sin(rot);
      const tone = 0.85 + r() * 0.25;
      for (let v = 0; v < tp.length / 3; v++) {
        const lx = tp[v * 3] * s * 2.2, ly = tp[v * 3 + 1] * s, lz = tp[v * 3 + 2] * s * 2.2;
        pos.push(x + lx * cr - lz * sr, y + ly, z + lx * sr + lz * cr); nor.push(0, 1, 0);
        const t = ta[v], k2 = (0.78 + t * 0.42) * tone;
        col.push(c[0] * k2 + t * 0.025, c[1] * k2 + t * 0.04, c[2] * k2 + t * 0.004);
        tip.push(t);
      }
    }
    if (!pos.length) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    g.setAttribute('tip', new THREE.Float32BufferAttribute(tip, 1));
    g.computeBoundingSphere();
    const m = new THREE.Mesh(g, this.mat); m.receiveShadow = true; m.frustumCulled = true;
    return m;
  }
  update(dt, cam, player, budget = 2) {
    this.uni.uT.value += dt;
    if (player) this.uni.uP.value.copy(player);
    if (!this.on || this.hidden) return;
    const S = this.cell, R = this.radius, ci0 = Math.floor((cam.x - R) / S), ci1 = Math.floor((cam.x + R) / S), cj0 = Math.floor((cam.z - R) / S), cj1 = Math.floor((cam.z + R) / S);
    const want = new Set();
    for (let i = ci0; i <= ci1; i++) for (let j = cj0; j <= cj1; j++) {
      const cx = (i + 0.5) * S - cam.x, cz = (j + 0.5) * S - cam.z;
      if (cx * cx + cz * cz > (R + S * 0.7) ** 2) continue;
      const key = i + ',' + j; want.add(key);
      if (!this.cache.has(key) && budget > 0) { budget--; const m = this.build(i, j); this.cache.set(key, m); if (m) this.group.add(m); }
    }
    for (const [key, m] of this.cache) if (!want.has(key)) { if (m) this.disposeChunk(m); this.cache.delete(key); }
  }
}
