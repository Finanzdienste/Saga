// Nachbearbeitung: Leuchten (Bloom), Unschärfe in der Ferne, Farbstimmung, Vignette.
// Alles selbst geschrieben statt der Three.js-Zusatzteile: weniger Durchgänge
// (billiger am Handy), eine Datei, und offline im Vorrat von sw.js.
//
// Stufe 2: Kantenglättung 4x, Leuchten in 4 Stufen, Ferne unscharf
// Stufe 1: Kantenglättung 2x, Leuchten in 3 Stufen
// Stufe 0: keine Nachbearbeitung (direkt auf den Bildschirm, gleiche Tonkurve)
import * as THREE from 'three';

const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

// 13 Abtastungen beim Verkleinern (weich, ohne Flimmern), wahlweise mit Schwelle
const DOWN = `
uniform sampler2D tIn; uniform vec2 uPx; uniform float uThr, uKnee; uniform bool uPre;
varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tIn, vUv + o * uPx).rgb; }
void main() {
  vec3 a = s(vec2(-2., -2.)), b = s(vec2(0., -2.)), c = s(vec2(2., -2.));
  vec3 d = s(vec2(-1., -1.)), e = s(vec2(1., -1.));
  vec3 f = s(vec2(-2., 0.)), g = s(vec2(0., 0.)), h = s(vec2(2., 0.));
  vec3 i = s(vec2(-1., 1.)), j = s(vec2(1., 1.));
  vec3 k = s(vec2(-2., 2.)), l = s(vec2(0., 2.)), m = s(vec2(2., 2.));
  vec3 col = (d + e + i + j) * 0.125 + (a + c + k + m) * 0.03125 + (b + f + h + l) * 0.0625 + g * 0.125;
  if (uPre) {
    // weiche Schwelle: nur Helles leuchtet, ohne harte Kante
    float br = max(col.r, max(col.g, col.b));
    float rq = clamp(br - uThr + uKnee, 0.0, 2.0 * uKnee);
    rq = rq * rq / (4.0 * uKnee + 1e-4);
    col *= max(rq, br - uThr) / max(br, 1e-4);
    col = min(col, vec3(30.0));
  }
  gl_FragColor = vec4(col, 1.0);
}`;

// Vergrößern mit Zeltfilter und Aufaddieren der nächsten Stufe
const UP = `
uniform sampler2D tIn, tAdd; uniform vec2 uPx; uniform float uR;
varying vec2 vUv;
vec3 s(vec2 o) { return texture2D(tIn, vUv + o * uPx * uR).rgb; }
void main() {
  vec3 c = s(vec2(0.)) * 4.0 + (s(vec2(-1., 0.)) + s(vec2(1., 0.)) + s(vec2(0., -1.)) + s(vec2(0., 1.))) * 2.0
    + s(vec2(-1., -1.)) + s(vec2(1., -1.)) + s(vec2(-1., 1.)) + s(vec2(1., 1.));
  gl_FragColor = vec4(c / 16.0 + texture2D(tAdd, vUv).rgb, 1.0);
}`;

const COMP = `
#include <packing>
uniform sampler2D tScene, tBloom, tDof, tDepth;
uniform float uBloom, uDof, uNear, uFar, uDofA, uDofB, uVig, uSat, uCon, uAsp, uFlash, uExp;
uniform vec3 uGain, uLift;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
#ifdef DOF
  float vz = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).x, uNear, uFar);
  c = mix(c, texture2D(tDof, vUv).rgb, smoothstep(uDofA, uDofB, vz) * uDof);
#endif
#ifdef BLOOM
  c += texture2D(tBloom, vUv).rgb * uBloom;
#endif
  // Farbstimmung: Sättigung, Kontrast um Mittelgrau, Tönung in Schatten und Licht
  c *= uExp;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  c = max(mix(vec3(l), c, uSat), 0.0);
  c = pow(c / 0.18 + 1e-5, vec3(uCon)) * 0.18;
  c = c * uGain + uLift * (1.0 - clamp(l * 3.0, 0.0, 1.0));
  vec2 d = (vUv - 0.5) * vec2(uAsp, 1.0);
  c *= 1.0 - uVig * smoothstep(0.25, 1.05, length(d) * 1.25);
  c += uFlash;
  // weiche Schulter statt hartem Abschneiden: Helles läuft sanft in Weiß aus,
  // alles darunter bleibt wie ohne Nachbearbeitung
  c = mix(c, 0.82 + 0.18 * (1.0 - exp(-(c - 0.82) / 0.18)), step(0.82, c));
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

// Farbstimmungen je Kapitel (und für den Vorspann)
export const GRADE = {
  1: { exp: 1.0, bloom: 0.45, thr: 1.0, sat: 1.0, con: 1.03, gain: '#fffbf5', lift: '#16243c', vig: 0.28 },
  2: { exp: 1.0, bloom: 0.45, thr: 1.0, sat: 1.0, con: 1.03, gain: '#fffdf8', lift: '#142238', vig: 0.26 },
  3: { exp: 1.0, bloom: 0.65, thr: 0.9, sat: 1.04, con: 1.05, gain: '#fff3e6', lift: '#2a1428', vig: 0.38 },
  4: { exp: 1.04, bloom: 0.5, thr: 0.9, sat: 0.9, con: 1.06, gain: '#f2f5fa', lift: '#0e1c2a', vig: 0.46 },
  5: { exp: 1.0, bloom: 0.5, thr: 1.05, sat: 0.97, con: 1.03, gain: '#f7faff', lift: '#14223a', vig: 0.3 },
  intro: { exp: 1.05, bloom: 0.9, thr: 0.8, sat: 1.08, con: 1.06, gain: '#fff2e6', lift: '#2a1028', vig: 0.55 },
};

export class Post {
  constructor(renderer, scene, camera) {
    this.r = renderer; this.scene = scene; this.camera = camera;
    // Helligkeit über 1 speichern (für das Leuchten) geht nicht auf jedem Gerät: dann 8 Bit
    const ex = renderer.extensions;
    this.type = ex.has('EXT_color_buffer_half_float') || ex.has('EXT_color_buffer_float') ? THREE.HalfFloatType : THREE.UnsignedByteType;
    this.level = 2; this.on = true; this.flash = 0;
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.quad = new THREE.Mesh(g); this.quad.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.quad);
    const mk = (fs, u, defines) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, defines: defines || {}, depthTest: false, depthWrite: false, toneMapped: false });
    this.mDown = mk(DOWN, { tIn: { value: null }, uPx: { value: new THREE.Vector2() }, uThr: { value: 1.3 }, uKnee: { value: 0.2 }, uPre: { value: false } });
    this.mUp = mk(UP, { tIn: { value: null }, tAdd: { value: null }, uPx: { value: new THREE.Vector2() }, uR: { value: 1 } });
    this.uC = {
      tScene: { value: null }, tBloom: { value: null }, tDof: { value: null }, tDepth: { value: null },
      uBloom: { value: 0.5 }, uDof: { value: 0.45 }, uNear: { value: 0.1 }, uFar: { value: 1400 }, uDofA: { value: 70 }, uDofB: { value: 260 },
      uVig: { value: 0.3 }, uExp: { value: 1 }, uSat: { value: 1.1 }, uCon: { value: 1.05 }, uAsp: { value: 1 }, uFlash: { value: 0 },
      uGain: { value: new THREE.Color(1, 1, 1) }, uLift: { value: new THREE.Color(0, 0, 0) },
    };
    this.mComp = new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMP, uniforms: this.uC, defines: { BLOOM: 1, DOF: 1 }, depthTest: false, depthWrite: false });
    this.rts = []; this.w = 0; this.h = 0;
    this.grade(1);
  }
  // Farbstimmung setzen (weich überblenden mit k < 1)
  grade(key, k = 1) {
    const g = GRADE[key] || GRADE[1], u = this.uC;
    const L = (a, b) => a + (b - a) * k;
    u.uBloom.value = L(u.uBloom.value, g.bloom); u.uSat.value = L(u.uSat.value, g.sat); u.uCon.value = L(u.uCon.value, g.con); u.uVig.value = L(u.uVig.value, g.vig);
    this.mDown.uniforms.uThr.value = L(this.mDown.uniforms.uThr.value, g.thr);
    u.uGain.value.lerp(new THREE.Color(g.gain), k); u.uLift.value.lerp(new THREE.Color(g.lift).multiplyScalar(0.5), k);
    u.uExp.value = L(u.uExp.value, g.exp);
    this.gradeKey = key;
  }
  setLevel(l) {
    this.level = l; this.on = l > 0;
    this.free();
    const d = this.mComp.defines; const dof = l >= 2, bloom = l >= 1;
    if (!!d.DOF !== dof || !!d.BLOOM !== bloom) {
      if (dof) d.DOF = 1; else delete d.DOF;
      if (bloom) d.BLOOM = 1; else delete d.BLOOM;
      this.mComp.needsUpdate = true;
    }
    if (this.w) this.setSize(this.w, this.h);
  }
  free() { for (const t of this.rts) t.dispose(); this.rts = []; if (this.main) { this.main.dispose(); if (this.main.depthTexture) this.main.depthTexture.dispose(); this.main = null; } }
  setSize(w, h) {
    this.w = w; this.h = h;
    if (!this.on) return;
    this.free();
    const pr = this.r.getPixelRatio(), W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr));
    const o = { type: this.type, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(W, H, { type: this.type, samples: this.level >= 2 ? 4 : 2, depthBuffer: true });
    if (this.level >= 2) { this.main.depthTexture = new THREE.DepthTexture(W, H); this.main.depthTexture.type = THREE.UnsignedIntType; }
    const rt = (s) => { const t = new THREE.WebGLRenderTarget(Math.max(1, Math.floor(W / s)), Math.max(1, Math.floor(H / s)), o); this.rts.push(t); return t; };
    this.half = rt(2);
    this.dof = this.level >= 2 ? rt(4) : null;
    const n = this.level >= 2 ? 4 : 3;
    this.down = []; this.up = [];
    for (let i = 0; i < n; i++) this.down.push(rt(4 << i));
    for (let i = 0; i < n - 1; i++) this.up.push(rt(4 << i));
    this.uC.uAsp.value = w / h;
  }
  pass(mat, target) { this.quad.material = mat; this.r.setRenderTarget(target); this.r.render(this.qs, this.cam); }
  downTo(src, dst, pre) {
    const u = this.mDown.uniforms; u.tIn.value = src.texture; u.uPx.value.set(1 / src.width, 1 / src.height); u.uPre.value = pre; this.pass(this.mDown, dst);
  }
  render() {
    const r = this.r;
    if (!this.on || !this.main) { r.setRenderTarget(null); r.render(this.scene, this.camera); return; }
    r.setRenderTarget(this.main); r.render(this.scene, this.camera);
    this.downTo(this.main, this.half, false);
    if (this.dof) this.downTo(this.half, this.dof, false);
    this.downTo(this.half, this.down[0], true);
    for (let i = 1; i < this.down.length; i++) this.downTo(this.down[i - 1], this.down[i], false);
    let src = this.down[this.down.length - 1];
    const u = this.mUp.uniforms;
    for (let i = this.up.length - 1; i >= 0; i--) {
      u.tIn.value = src.texture; u.tAdd.value = this.down[i].texture; u.uPx.value.set(1 / src.width, 1 / src.height);
      this.pass(this.mUp, this.up[i]); src = this.up[i];
    }
    const c = this.uC;
    c.tScene.value = this.main.texture; c.tBloom.value = src.texture; c.tDof.value = this.dof ? this.dof.texture : null;
    c.tDepth.value = this.main.depthTexture || null; c.uNear.value = this.camera.near; c.uFar.value = this.camera.far;
    c.uFlash.value = this.flash;
    this.pass(this.mComp, null);
  }
}

// Grafikstufe passt sich der Bildrate an: unter 45 Bildern pro Sekunde eine
// Stufe herunter, unter 28 noch eine. Steigt nur wieder, wenn es lange glatt lief.
export class AutoQuality {
  constructor(start, apply) { this.level = start; this.apply = apply; this.acc = 0; this.n = 0; this.wait = 3; this.good = 0; this.fail = [false, false, false]; this.log = []; }
  frame(rawDt) {
    if (rawDt > 0.25) { this.acc = 0; this.n = 0; this.wait = Math.max(this.wait, 1); return; } // Pause, Tab im Hintergrund
    if (this.wait > 0) { this.wait -= rawDt; return; }
    this.acc += rawDt; this.n++;
    if (this.acc < 2) return;
    const fps = this.n / this.acc; this.acc = 0; this.n = 0;
    this.log.push(Math.round(fps)); if (this.log.length > 20) this.log.shift();
    const down = this.level === 2 ? fps < 45 : this.level === 1 ? fps < 28 : false;
    if (down) { this.fail[this.level] = true; this.set(this.level - 1); return; }
    if (fps >= 57 && this.level < 2 && !this.fail[this.level + 1]) { if (++this.good >= 4) this.set(this.level + 1); }
    else this.good = 0;
  }
  set(l) { this.level = l; this.good = 0; this.wait = 3; this.acc = 0; this.n = 0; this.apply(l); }
}
