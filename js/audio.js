// Synthetische Klänge (WebAudio) – keine Dateien nötig
export class Sound {
  constructor() { this.ctx = null; this.muted = false; this.musicOn = true; this.music = null; }
  init() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {}); return; }
    try {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = 0.55; this.master.connect(this.ctx.destination);
      const len = this.ctx.sampleRate * 1.0;
      this.noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    } catch (e) { this.ctx = null; }
  }
  setMuted(m) { this.muted = m; if (this.master) this.master.gain.value = m ? 0 : 0.55; }
  _env(node, t, a, d, peak) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); node.connect(g); g.connect(this.master); return g; }
  noise(dur, f0, f1, q = 1, peak = 0.5, type = 'bandpass', a = 0.005) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime, s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    s.connect(f); this._env(f, t, a, dur, peak); s.start(t); s.stop(t + dur + 0.05);
  }
  tone(dur, f0, f1, type = 'sine', peak = 0.3, a = 0.005, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay, o = this.ctx.createOscillator(); o.type = type;
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    this._env(o, t, a, dur, peak); o.start(t); o.stop(t + dur + 0.05);
  }
  swing(heavy) { this.noise(heavy ? 0.28 : 0.16, heavy ? 500 : 900, heavy ? 2200 : 3200, 1.2, heavy ? 0.35 : 0.25); }
  hit(heavy) { this.noise(0.12, 1200, 200, 0.8, 0.6, 'lowpass'); this.tone(heavy ? 0.25 : 0.14, heavy ? 140 : 190, 50, 'triangle', heavy ? 0.6 : 0.4); }
  wood() { this.tone(0.1, 420, 180, 'triangle', 0.4); this.noise(0.08, 2000, 600, 2, 0.3); }
  clang() { this.tone(0.35, 1240, 1100, 'square', 0.12); this.tone(0.3, 1870, 1800, 'sine', 0.15); this.noise(0.05, 4000, 3000, 2, 0.3); }
  hurt() { this.tone(0.18, 300, 120, 'sawtooth', 0.22); this.noise(0.1, 800, 200, 1, 0.3, 'lowpass'); }
  roll() { this.noise(0.25, 300, 120, 0.7, 0.3, 'lowpass', 0.02); }
  step() { this.noise(0.05, 400, 150, 1, 0.08, 'lowpass'); }
  pickup() { this.tone(0.12, 660, 990, 'triangle', 0.25); this.tone(0.18, 990, 1320, 'triangle', 0.22, 0.005, 0.08); }
  ruhm() { [523, 659, 784].forEach((f, i) => this.tone(0.3, f, f, 'triangle', 0.18, 0.01, i * 0.07)); }
  grow() { [392, 523, 659, 784, 1046].forEach((f, i) => this.tone(0.35, f, f * 1.01, 'triangle', 0.2, 0.01, i * 0.08)); }
  horn() { if (!this.ctx || this.muted) return; [0, 0.05].forEach((d) => this.tone(1.6, 110 + d * 40, 112, 'sawtooth', 0.12, 0.25, d)); this.tone(1.6, 165, 166, 'sawtooth', 0.08, 0.3, 0.1); }
  thud() { this.tone(0.4, 90, 35, 'sine', 0.8); this.noise(0.3, 400, 60, 0.7, 0.5, 'lowpass'); }
  roar() { this.tone(0.9, 110, 60, 'sawtooth', 0.3, 0.08); this.noise(0.9, 600, 150, 0.6, 0.4, 'lowpass', 0.08); }
  // Rauschen in Schleife (für Klänge, die länger als eine Sekunde dauern)
  _loop(dur, f0, f1, q, peak, type, a, delay = 0) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime + delay, s = this.ctx.createBufferSource(); s.buffer = this.noiseBuf; s.loop = true;
    const f = this.ctx.createBiquadFilter(); f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
    s.connect(f); this._env(f, t, a, dur, peak); s.start(t); s.stop(t + a + dur + 0.05);
  }
  // Drachengebrüll: tief, rau, lang
  dragonRoar(k = 1) {
    this.tone(1.7 * k, 150, 52, 'sawtooth', 0.32 * k, 0.12); this.tone(1.6 * k, 98, 38, 'square', 0.16 * k, 0.15);
    this.tone(1.2 * k, 230, 110, 'sawtooth', 0.1 * k, 0.1, 0.1);
    this._loop(1.8 * k, 1100, 180, 0.5, 0.55 * k, 'lowpass', 0.12);
  }
  // Feueratem: Fauchen und Prasseln
  fire(dur = 2) {
    this._loop(dur, 500, 260, 0.4, 0.6, 'lowpass', 0.12); this._loop(dur, 2600, 1300, 0.7, 0.16, 'bandpass', 0.15);
    for (let i = 0; i < 9; i++) this._loop(0.06, 3000, 1500, 2, 0.12, 'bandpass', 0.004, 0.2 + Math.random() * (dur - 0.3));
  }
  // Plattenkratzer beim Standbild
  scratch() {
    [[0, 2600, 320, 0.13, 0.7], [0.14, 380, 2400, 0.1, 0.6], [0.26, 2000, 160, 0.22, 0.5]].forEach(([d, f0, f1, dur, pk]) => this._loop(dur, f0, f1, 3, pk, 'bandpass', 0.004, d));
    this.tone(0.3, 140, 60, 'sawtooth', 0.15, 0.005, 0.02);
  }
  howl() { this.tone(1.2, 420, 600, 'sine', 0.12, 0.2); this.tone(0.8, 600, 380, 'sine', 0.1, 0.1, 1.0); }
  cluck() { this.tone(0.06, 900, 600, 'square', 0.08); this.tone(0.06, 1000, 700, 'square', 0.07, 0.005, 0.09); }
  arrow() { this.noise(0.18, 3000, 1500, 3, 0.2); }
  ui() { this.tone(0.07, 700, 900, 'triangle', 0.15); }
  death() { [392, 330, 262, 196].forEach((f, i) => this.tone(0.5, f, f * 0.98, 'triangle', 0.2, 0.02, i * 0.18)); }
  victory() { [392, 523, 659, 784, 659, 784, 1046].forEach((f, i) => this.tone(0.45, f, f, 'triangle', 0.2, 0.01, i * 0.16)); }
  // ruhige Hintergrundmusik: Bordun + einfache Melodie
  startMusic(mood = 'calm') {
    if (!this.ctx) return;
    this.stopMusic();
    const ctx = this.ctx, out = ctx.createGain(); out.gain.value = this.musicOn ? 0.0001 : 0; out.connect(this.master);
    out.gain.exponentialRampToValueAtTime(this.musicOn ? 0.18 : 0.0001, ctx.currentTime + 2);
    const nodes = [];
    const root = mood === 'battle' ? 73.4 : mood === 'winter' ? 82.4 : 98;
    for (const [m, type, g] of [[1, 'sawtooth', 0.08], [1.5, 'triangle', 0.1], [2, 'sine', 0.06]]) {
      const o = ctx.createOscillator(); o.type = type; o.frequency.value = root * m; o.detune.value = (Math.random() - 0.5) * 10;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 500;
      const gg = ctx.createGain(); gg.gain.value = g;
      o.connect(f); f.connect(gg); gg.connect(out); o.start(); nodes.push(o);
    }
    const scale = [0, 3, 5, 7, 10, 12, 15];
    let step = 0;
    const tick = () => {
      if (!this.music || this.muted) return;
      const t = ctx.currentTime;
      if (mood === 'battle' || step % 2 === 0) {
        const d = ctx.createOscillator(); d.type = 'sine'; d.frequency.setValueAtTime(mood === 'battle' ? 110 : 80, t); d.frequency.exponentialRampToValueAtTime(40, t + 0.25);
        const dg = ctx.createGain(); dg.gain.setValueAtTime(mood === 'battle' ? 0.6 : 0.3, t); dg.gain.exponentialRampToValueAtTime(0.001, t + 0.3); d.connect(dg); dg.connect(out); d.start(t); d.stop(t + 0.35);
      }
      if (step % 4 === 2 && Math.random() < 0.8) {
        const n = scale[Math.floor(Math.random() * scale.length)];
        const f = root * 4 * Math.pow(2, n / 12);
        const o = ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = f;
        const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.12, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
        o.connect(g); g.connect(out); o.start(t); o.stop(t + 1.5);
      }
      step++;
    };
    const iv = setInterval(tick, mood === 'battle' ? 330 : 600);
    this.music = { out, nodes, iv };
  }
  stopMusic() {
    if (!this.music) return;
    const m = this.music; this.music = null; clearInterval(m.iv);
    try { m.out.gain.exponentialRampToValueAtTime(0.0001, this.ctx.currentTime + 1); } catch (e) {}
    setTimeout(() => { m.nodes.forEach((o) => { try { o.stop(); } catch (e) {} }); m.out.disconnect(); }, 1200);
  }
  setMusic(on) { this.musicOn = on; if (this.music) this.music.out.gain.value = on ? 0.18 : 0; }
}
