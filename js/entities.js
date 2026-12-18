// Spielerin, Gegner, NPCs, Geschosse, Aufsammelbares
import * as THREE from 'three';
import { heightAt } from './world.js';
import { Humanoid, Quad, Chicken, HERO_STAGE, buildHero, buildDummy } from './models.js';
import { clamp, lerp, angDiff, ease } from './util.js';
import { GEO } from './world.js';

const V = new THREE.Vector3(), V2 = new THREE.Vector3(), T1 = new THREE.Vector3(), T2 = new THREE.Vector3(), LOOK = new THREE.Vector3(), D = new THREE.Vector3();
const WHITE = new THREE.Color('#ffffff'), RED = new THREE.Color('#ff2a1a'), GOLD = new THREE.Color('#ffb52a');

// Schwierigkeit (Version 8): wirkt sofort, auch mitten im Kampf
// dmgIn: Schaden an Amy · dmgOut: Amys Schaden · wind: Ausholzeit der Gegner ·
// cd: Pause zwischen Angriffen · tokens: wie viele gleichzeitig angreifen ·
// tire: Länge der Verschnaufpausen der Bosse · food: Essen beim Taumeln der Bosse
export const DIFF = {
  leicht: { name: 'Leicht', dmgIn: 0.55, dmgOut: 1.3, wind: 1.3, cd: 1.25, tokens: 1, tire: 1.35, food: 2 },
  normal: { name: 'Normal', dmgIn: 1, dmgOut: 1, wind: 1, cd: 1, tokens: 2, tire: 1, food: 1 },
  schwer: { name: 'Schwer', dmgIn: 1.5, dmgOut: 0.8, wind: 0.8, cd: 0.8, tokens: 3, tire: 0.6, food: 0 },
};
export const dk = (G) => DIFF[G.diff] || DIFF.normal;

export const STATS = {
  1: { hp: 60, dmg: 9, spd: 4.6 },
  2: { hp: 110, dmg: 17, spd: 5.0 },
  3: { hp: 170, dmg: 28, spd: 5.3 },
  4: { hp: 250, dmg: 42, spd: 5.5 },
  5: { hp: 360, dmg: 62, spd: 5.8 },
};

// ================= Spielerin =================
export class Player {
  constructor(G) {
    this.G = G;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.radius = 0.35;
    this.act = null; this.buffer = null; this.combo = 0;
    this.stamina = 100; this.stamDelay = 0; this.rage = 0; this.berserk = 0;
    this.blockW = 0; this.blockStart = -9; this.inv = 0; this.hurtT = 0; this.dead = false; this.deadT = 0;
    this.throwCd = 0; this.lastCombat = -99; this.speedNow = 0;
    this.prog = 0; this.h = 1.1; this.w = 0.9;
  }
  setChapter(ch, look, prog = 0, extra) {
    this.ch = ch; this.look = look;
    if (this.model) { this.G.scene.remove(this.model.root); this.model.dispose(); }
    this.model = buildHero(ch, look, extra);
    this.G.scene.add(this.model.root);
    const st = HERO_STAGE[ch];
    this.prog = prog;
    this.h = this.hT = lerp(st.hMin, st.hMax, prog); this.w = this.wT = lerp(st.wMin, st.wMax, prog);
    this.model.setHeight(this.h); this.model.setBuild(this.w);
    this.updateStats(); this.hp = this.maxHp;
  }
  setProgress(prog) {
    const st = HERO_STAGE[this.ch];
    this.prog = clamp(prog, 0, 1);
    this.hT = lerp(st.hMin, st.hMax, this.prog); this.wT = lerp(st.wMin, st.wMax, this.prog);
    const old = this.maxHp; this.updateStats(); this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - old));
  }
  forceSize(h, w) { this.hT = this.h = h; this.wT = this.w = w; this.model.setHeight(h); this.model.setBuild(w); }
  updateStats() {
    const s = STATS[this.ch];
    this.maxHp = Math.round(s.hp * (1 + 0.3 * this.prog));
    this.dmg = s.dmg * (1 + 0.3 * this.prog);
    this.spd = s.spd;
  }
  get hasShield() { return this.ch >= 3; }
  get canThrow() { return this.ch >= 2; }
  get canRage() { return this.ch >= 3; }
  get range() { return 0.55 * this.h + (this.model.reach || 0.4) * this.h * 0.9 + 0.3; }
  place(x, z, yaw = 0) { this.pos.set(x, heightAt(x, z), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.act = null; }

  softTarget(dirYaw) {
    let best = null, bd = 1e9;
    const R = 3 + this.h * 1.5;
    for (const e of this.G.enemies) {
      if (!e.alive || e.passive || e.noTarget) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz) - e.radius;
      if (d > R) continue;
      const a = Math.abs(angDiff(dirYaw, Math.atan2(dx, dz)));
      if (a > 1.9) continue;
      const score = d + a * 1.5;
      if (score < bd) { bd = score; best = e; }
    }
    return best;
  }
  startAct(type, dur, extra = {}) { this.act = { type, t: 0, dur, hit: false, ...extra }; }
  update(dt, inp) {
    const G = this.G;
    if (this.dead) { this.deadT += dt; this.model.update(dt, { dead: Math.min(1, this.deadT * 1.5) }); this.syncModel(); return; }
    // Größe angleichen
    if (Math.abs(this.h - this.hT) > 0.001 || Math.abs(this.w - this.wT) > 0.001) {
      this.h = lerp(this.h, this.hT, Math.min(1, dt * 2.5)); this.w = lerp(this.w, this.wT, Math.min(1, dt * 2.5));
      this.model.setHeight(this.h);
      if (Math.abs(this.w - this.model.w) > 0.004) this.model.setBuild(this.w);
    }
    this.radius = 0.22 + this.h * 0.1 * this.w;
    this.inv = Math.max(0, this.inv - dt); this.hurtT = Math.max(0, this.hurtT - dt); this.throwCd = Math.max(0, this.throwCd - dt);
    if (this.berserk > 0) { this.berserk -= dt; if (this.berserk <= 0) { G.ui.toast('Die Berserkerwut verfliegt.'); this.model.flash(RED, 0); } }
    // Ausdauer
    this.stamDelay -= dt;
    if (this.stamDelay <= 0) this.stamina = Math.min(100, this.stamina + dt * 32);
    // Regeneration außerhalb des Kampfes
    if (G.time - this.lastCombat > 5 && this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.08 * dt);
    const canAct = !G.lockInput;
    const mv = canAct ? inp.move : { x: 0, z: 0 };
    const mlen = Math.hypot(mv.x, mv.z);
    // Blocken
    const wantBlock = canAct && inp.block && (!this.act || this.act.type === 'hurt');
    if (wantBlock && this.blockW === 0) this.blockStart = G.time;
    this.blockW = clamp(this.blockW + (wantBlock ? dt * 10 : -dt * 8), 0, 1);
    // Aktionen
    if (canAct) {
      if (inp.roll && this.stamina >= 18 && (!this.act || this.act.type === 'hurt' || (this.act.t > this.act.dur * 0.55 && this.act.type !== 'roll'))) {
        const ry = mlen > 0.1 ? Math.atan2(mv.x, mv.z) : this.yaw;
        this.yaw = ry; this.startAct('roll', 0.5); this.stamina -= 18; this.stamDelay = 0.6; this.inv = 0.38; G.snd.roll(); this.buffer = null;
      } else if (inp.light) {
        if (!this.act) this.startLight(mv, mlen);
        else if (this.act.type === 'light' && this.act.t > this.act.dur * 0.35) this.buffer = 'light';
        else if (this.act.type === 'roll' && this.act.t > 0.3) this.buffer = 'light';
      } else if (inp.heavy) {
        if (!this.act && this.stamina >= 15) this.startHeavy(mv, mlen);
        else if (this.act && (this.act.type === 'light' && this.act.t > this.act.dur * 0.4)) this.buffer = 'heavy';
      } else if (inp.throw && this.canThrow && !this.act && this.throwCd <= 0 && this.stamina >= 8) {
        this.yaw = inp.camYaw; this.startAct('throw', 0.42); this.throwCd = 0.7; this.stamina -= 8; this.stamDelay = 0.4;
      } else if (inp.rage && this.canRage && this.rage >= 100 && this.berserk <= 0) {
        this.berserk = 12; this.rage = 0; G.snd.roar(); G.fx.burst(V.copy(this.pos).setY(this.pos.y + this.h * 0.6), '#ff5a2a', 30, 5, 0.14, 0.8, 3, 6);
        G.ui.toast('BERSERKERWUT!', 'big'); G.fx.shake = 0.5;
      }
    }
    let speedMul = 1, wantDir = null;
    if (this.berserk > 0) speedMul *= 1.25;
    if (this.act) {
      const a = this.act; a.t += dt * (this.berserk > 0 && a.type !== 'roll' ? 1.25 : 1);
      if (a.type === 'roll') {
        const k = 1 - a.t / a.dur;
        V.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar((6 + this.h * 2.2) * (0.5 + k));
        this.moveBy(V.x * dt, V.z * dt);
      } else if (a.type === 'light' || a.type === 'heavy') {
        if (a.target && a.target.alive && a.t < a.dur * 0.5) { const ty = Math.atan2(a.target.pos.x - this.pos.x, a.target.pos.z - this.pos.z); this.yaw += angDiff(this.yaw, ty) * Math.min(1, dt * 14); }
        const hitAt = a.dur * (a.type === 'heavy' ? 0.58 : 0.5);
        if (a.t > hitAt - 0.12 && a.t < hitAt + 0.02) { V.set(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(a.type === 'heavy' ? 4 : 2.2); this.moveBy(V.x * dt, V.z * dt); }
        if (!a.hit && a.t >= hitAt) { a.hit = true; this.doHit(a); }
        if (!a.swung && a.t >= hitAt - 0.1) { a.swung = true; G.snd.swing(a.type === 'heavy'); }
        // Schwungspur, solange die Klinge durch die Luft fährt
        const k = a.t / a.dur, win = a.type === 'heavy' ? [0.44, 0.8] : a.combo === 3 ? [0.3, 0.72] : [0.28, 0.68];
        if (k >= win[0] && k <= win[1] && !a.trail) a.trail = G.fx.trail(this.berserk > 0 ? '#ffb08a' : a.type === 'heavy' ? '#fff3c8' : '#ffffff', a.type === 'heavy' ? 0.2 : 0.15);
        else if (a.trail && k > win[1]) a.trail.end();
      } else if (a.type === 'throw') {
        if (!a.hit && a.t >= a.dur * 0.5) { a.hit = true; this.throwAxe(inp); }
      }
      if (a.t >= a.dur) {
        if (a.trail) a.trail.end();
        this.act = null;
        const b = this.buffer; this.buffer = null;
        if (b === 'light') this.startLight(mv, mlen, true);
        else if (b === 'heavy' && this.stamina >= 15) this.startHeavy(mv, mlen);
        else this.combo = 0;
      }
    }
    // Bewegung
    if (!this.act || this.act.type === 'hurt') {
      const sprint = inp.sprint && mlen > 0.1 && this.stamina > 1 && this.blockW < 0.3;
      let sp = this.spd * speedMul * (sprint ? 1.55 : 1) * (this.blockW > 0.3 ? 0.45 : 1) * (this.act ? 0.3 : 1);
      if (sprint) { this.stamina -= dt * 14; this.stamDelay = 0.4; }
      const tx = mv.x * sp, tz = mv.z * sp;
      this.vel.x = lerp(this.vel.x, tx, Math.min(1, dt * 12)); this.vel.z = lerp(this.vel.z, tz, Math.min(1, dt * 12));
      if (mlen > 0.1) wantDir = Math.atan2(mv.x, mv.z);
      const L = G.lock && G.lock.alive ? G.lock : null;
      if (L && (mlen < 0.1 || this.blockW > 0.3)) wantDir = Math.atan2(L.pos.x - this.pos.x, L.pos.z - this.pos.z);
      else if (this.blockW > 0.3 && inp.camYaw !== undefined) wantDir = inp.camYaw;
    } else { this.vel.multiplyScalar(Math.max(0, 1 - dt * 10)); }
    if (wantDir !== null) this.yaw += angDiff(this.yaw, wantDir) * Math.min(1, dt * 12);
    this.moveBy(this.vel.x * dt, this.vel.z * dt);
    this.speedNow = Math.hypot(this.vel.x, this.vel.z);
    this.syncModel();
    // Kampfhaltung und Blick: nächster wacher Gegner, sonst eine nahe Person
    let near = null, nd = 13;
    for (const e of G.enemies) {
      if (!e.alive || !e.alert || e.passive || e.noTarget) continue;
      const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) - e.radius;
      if (d < nd) { nd = d; near = e; }
    }
    let look = null;
    if (near) look = LOOK.copy(near.pos).setY(near.pos.y + near.h * (near.cfg.quad ? 0.45 : near.cfg.giant ? 0.75 : 0.85));
    else {
      for (const id in G.npcs) { const n = G.npcs[id]; if (Math.hypot(n.pos.x - this.pos.x, n.pos.z - this.pos.z) < 4.5) { look = LOOK.copy(n.pos).setY(n.pos.y + n.h * 0.92); break; } }
    }
    // Animation
    const a = this.act;
    this.model.update(dt, {
      combat: !!near || G.time - this.lastCombat < 3, look,
      speed: this.speedNow,
      action: a && (a.type === 'light' ? 'light' + a.combo : a.type === 'heavy' ? 'heavy' : a.type === 'throw' ? 'throw' : a.type === 'lift' ? 'lift' : a.type === 'cheer' ? 'cheer' : null),
      at: a ? clamp(a.t / a.dur, 0, 1) : 0,
      roll: a && a.type === 'roll' ? clamp(a.t / a.dur, 0, 1) : 0,
      block: this.blockW, hurt: this.hurtT > 0 ? this.hurtT / 0.3 : 0,
    });
    if (a && a.trail && a.trail.open && this.model.weaponEdge(T1, T2)) a.trail.add(T1, T2);
    // Schritte: Staub beim Rennen, Schnee im Norden
    if (this.model.stepped && this.speedNow > 1.2) {
      G.snd.step && G.snd.step(this.speedNow > 6);
      if (this.speedNow > 5.6) G.fx.burst(V.copy(this.pos).setY(this.pos.y + 0.04), this.ch === 5 ? '#f2f7fa' : '#b9a888', 2, 1.1, 0.05 + this.h * 0.015, 0.35, 0.5, 2);
    }
    if (this.berserk > 0) this.model.flash(RED, 0.25 + Math.sin(G.time * 10) * 0.1);
  }
  // anvisierter Gegner, wenn er in Reichweite ist
  lockTarget(extra = 0) {
    const L = this.G.lock;
    if (!L || !L.alive) return null;
    return Math.hypot(L.pos.x - this.pos.x, L.pos.z - this.pos.z) - L.radius < 3 + this.h * 1.5 + extra ? L : null;
  }
  startLight(mv, mlen, chained = false) {
    this.combo = chained ? (this.combo % 3) + 1 : 1;
    const dir = mlen > 0.1 ? Math.atan2(mv.x, mv.z) : this.yaw;
    const tgt = this.lockTarget(1) || this.softTarget(dir);
    if (tgt) this.yaw = this.yaw + angDiff(this.yaw, Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z)) * 0.6; else this.yaw = dir;
    this.startAct('light', this.combo === 3 ? 0.55 : 0.42, { combo: this.combo, target: tgt });
  }
  startHeavy(mv, mlen) {
    const dir = mlen > 0.1 ? Math.atan2(mv.x, mv.z) : this.yaw;
    const tgt = this.lockTarget(1.5) || this.softTarget(dir);
    if (tgt) this.yaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z); else this.yaw = dir;
    this.stamina -= 15; this.stamDelay = 0.7;
    this.startAct('heavy', 0.85, { target: tgt });
  }
  doHit(a) {
    const G = this.G, heavy = a.type === 'heavy';
    const mult = (heavy ? 2.4 : a.combo === 3 ? 1.5 : 1) * (this.berserk > 0 ? 1.8 : 1);
    const range = this.range * (heavy ? 1.15 : 1), cone = heavy ? 0.1 : 0.3;
    const fwd = V2.set(Math.sin(this.yaw), 0, Math.cos(this.yaw));
    const c = V.copy(this.pos).addScaledVector(fwd, 0.15); c.y += this.h * 0.55;
    let any = false;
    for (const e of G.enemies) {
      if (!e.alive || e.noHit) continue;
      const dx = e.pos.x - this.pos.x, dz = e.pos.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d - e.radius > range) continue;
      if (d > 0.01 && (dx * fwd.x + dz * fwd.z) / d < cone && d > e.radius + 0.3) continue;
      const dmg = this.dmg * mult * (0.9 + Math.random() * 0.2);
      e.damage(dmg, this, { heavy, knock: heavy ? 6 : 2.5 });
      any = true;
    }
    for (const o of G.breakables) {
      if (!o.alive) continue;
      const dx = o.x - this.pos.x, dz = o.z - this.pos.z, d = Math.hypot(dx, dz);
      if (d - o.r > range) continue;
      if (d > 0.01 && (dx * fwd.x + dz * fwd.z) / d < cone && d > o.r + 0.3) continue;
      o.hit(this.dmg * mult, heavy); any = true;
    }
    if (any) {
      this.lastCombat = G.time;
      // Trefferstopp und Wackeln: je schwerer der Schlag, desto mehr Wucht
      G.stop(heavy ? 0.1 : a.combo === 3 ? 0.07 : 0.05);
      G.fx.shake = Math.max(G.fx.shake, heavy ? 0.34 : a.combo === 3 ? 0.22 : 0.13);
      if (heavy || a.combo === 3) G.fx.kick = heavy ? 1 : 0.5;
    }
    // schwerer Schlag und Abschluss der Kombo lassen den Boden beben
    if (heavy || a.combo === 3) {
      const gx = this.pos.x + fwd.x * range * 0.6, gz = this.pos.z + fwd.z * range * 0.6, gy = heightAt(gx, gz);
      G.fx.shock(gx, gy, gz, heavy ? range * 0.9 : range * 0.6, this.berserk > 0 ? '#ffb08a' : '#fff6dc', 0.35);
      G.fx.dust(V.set(gx, gy + 0.1, gz), heavy ? 10 : 5, this.ch === 5 ? '#f2f7fa' : '#b9a888');
    }
  }
  throwAxe(inp) {
    const G = this.G;
    const dir = new THREE.Vector3(Math.sin(inp.camYaw) * Math.cos(inp.camPitch), Math.sin(inp.camPitch) + 0.06, Math.cos(inp.camYaw) * Math.cos(inp.camPitch)).normalize();
    // leichte Zielhilfe
    let best = null, bd = 0.97;
    for (const t of [...G.enemies.filter((e) => e.alive && !e.passive && !e.noHit), ...G.targets.filter((t) => t.alive)]) {
      const p = t.aimPoint ? t.aimPoint() : V2.copy(t.pos).setY(t.pos.y + 0.6);
      const d = V.copy(p).sub(this.pos).setY(p.y - this.pos.y - this.h * 0.8);
      const len = d.length(); if (len > 35) continue;
      const dot = d.normalize().dot(dir);
      if (dot > bd) { bd = dot; best = p.clone(); }
    }
    const start = this.pos.clone(); start.y += this.h * 0.85;
    if (G.lock && G.lock.alive && G.lock.pos.distanceTo(this.pos) < 35) best = G.lock.aimPoint().clone();
    if (best) { dir.copy(best).sub(start); const len = dir.length(); dir.normalize(); dir.y += len * 0.006; dir.normalize(); }
    G.projectiles.push(new Projectile(G, 'axe', start, dir.multiplyScalar(26), { owner: 'player', dmg: this.dmg * 0.9 * (this.berserk > 0 ? 1.8 : 1), grav: 4 }));
    G.snd.swing(false);
  }
  moveBy(dx, dz) {
    const G = this.G;
    const nx = this.pos.x + dx, nz = this.pos.z + dz;
    if (G.world.walkable(nx, nz) && G.canEnter(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
    else if (G.world.walkable(nx, this.pos.z) && G.canEnter(nx, this.pos.z)) this.pos.x = nx;
    else if (G.world.walkable(this.pos.x, nz) && G.canEnter(this.pos.x, nz)) this.pos.z = nz;
    G.world.col.resolve(this.pos, this.radius);
    this.pos.y = heightAt(this.pos.x, this.pos.z);
  }
  syncModel() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  // Schaden erhalten
  damage(amount, from, o = {}) {
    const G = this.G;
    if (this.dead || G.lockInput) return false;
    if (this.inv > 0 || (this.act && this.act.type === 'roll' && this.act.t < this.act.dur * 0.8)) { if (!o.aoe) G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h), 'Ausgewichen', 'dodge'); return false; }
    this.lastCombat = G.time;
    let dmg = amount * dk(G).dmgIn * (this.berserk > 0 ? 0.5 : 1);
    if (this.blockW > 0.6 && from && !o.unblockable) {
      const dx = from.pos.x - this.pos.x, dz = from.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
      const facing = (dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d;
      if (facing > 0.2) {
        if (G.time - this.blockStart < 0.25 && from.stun) {
          from.stun(1.4); G.snd.clang(); G.fx.sparkle(V.copy(this.pos).setY(this.pos.y + this.h * 0.7), '#ffffff', 20);
          V.set(this.pos.x + (dx / d) * this.radius * 1.6, this.pos.y + this.h * 0.7, this.pos.z + (dz / d) * this.radius * 1.6);
          G.fx.impact(V, '#ffffff', 1.4 + this.h * 0.3); G.fx.sparks(V, '#fff2c0', 22, 8, D.set(dx / d, 0.3, dz / d));
          G.stop(0.12); G.fx.shake = Math.max(G.fx.shake, 0.3); G.fx.kick = 0.7;
          G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h), 'Parade!', 'parry'); this.rage = Math.min(100, this.rage + 15);
          G.emit('parry'); return false;
        }
        const red = this.hasShield ? 0.85 : 0.5;
        this.stamina -= amount * (this.hasShield ? 0.6 : 1); this.stamDelay = 0.8;
        if (this.stamina > 0) {
          dmg *= 1 - red; G.snd.clang();
          V.set(this.pos.x + (dx / d) * this.radius * 1.5, this.pos.y + this.h * 0.65, this.pos.z + (dz / d) * this.radius * 1.5);
          G.fx.impact(V, '#ffe9a0', 0.8 + this.h * 0.2); G.fx.sparks(V, '#ffe2a0', 12, 6, D.set(dx / d, 0.2, dz / d));
          G.stop(0.04); G.fx.shake = Math.max(G.fx.shake, 0.12);
        }
        else { this.stamina = 0; this.blockW = 0; G.ui.toast('Deckung durchbrochen!'); }
      }
    }
    dmg = Math.max(1, Math.round(dmg));
    this.hp -= dmg;
    this.rage = Math.min(100, this.rage + dmg * 0.6);
    G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h), '-' + dmg, 'hurt');
    G.ui.hurtFlash();
    this.model.flash(RED, 0.6); setTimeout(() => this.model && this.model.flash(RED, this.berserk > 0 ? 0.25 : 0), 110);
    G.snd.hurt(); G.fx.shake = Math.max(G.fx.shake, 0.18 + Math.min(0.5, dmg / this.maxHp * 2));
    G.stop(0.04 + Math.min(0.06, dmg / this.maxHp * 0.3));
    if (o.knock && from) { const dx = this.pos.x - from.pos.x, dz = this.pos.z - from.pos.z, d = Math.hypot(dx, dz) || 1; this.vel.x += (dx / d) * o.knock; this.vel.z += (dz / d) * o.knock; }
    if (dmg > this.maxHp * 0.08 && (!this.act || this.act.type !== 'heavy')) { this.act = { type: 'hurt', t: 0, dur: 0.3 }; this.hurtT = 0.3; }
    if (this.hp <= 0) { this.hp = 0; this.dead = true; this.deadT = 0; G.onPlayerDeath(); }
    return true;
  }
}

// ================= Gegnertypen =================
const fox = () => new Quad({ len: 0.7, legH: 0.28, bodyH: 0.26, bodyW: 0.24, color: '#c8642a', color2: '#f2e6d6', head: 0.24, snout: 0.14, ears: true, tail: 0.45, tailColor: '#e9e0d0' });
const wolf = (c = '#7d7a74') => new Quad({ len: 1.15, legH: 0.48, bodyH: 0.4, bodyW: 0.36, color: c, color2: '#c9c3b8', head: 0.32, snout: 0.18, ears: true, tail: 0.5, mane: '#5e5b56' });
const boar = () => new Quad({ len: 1.7, legH: 0.45, bodyH: 0.85, bodyW: 0.9, color: '#4a3a2e', color2: '#6b5646', head: 0.55, snout: 0.25, ears: true, tusks: true, tail: 0.2, hump: true, mane: '#2e241c', glow: true });
const bear = () => new Quad({ len: 2.0, legH: 0.7, bodyH: 1.0, bodyW: 1.0, color: '#5a3e2a', color2: '#7a5a3e', head: 0.6, snout: 0.25, roundEars: true, hump: true, tail: 0.12 });
const sheep = () => new Quad({ len: 0.9, legH: 0.35, bodyH: 0.45, bodyW: 0.45, color: '#2b2522', color2: '#2b2522', head: 0.24, snout: 0.08, ears: true, wool: true });
const bTunics = ['#6b5a45', '#5a4f43', '#4f4a3e', '#6e4c36', '#4a3f35'];
const bandit = (i = 0, o = {}) => new Humanoid({ skin: ['#e0b090', '#c99a78', '#e8c0a0'][i % 3], hair: ['#3a2a1c', '#6b4428', '#8a6a3a', '#26201c'][i % 4], hairStyle: i % 2 ? 'short' : 'bald', beard: i % 3 !== 1, tunic: bTunics[i % 5], pants: '#3d342b', hood: i % 4 === 2 ? '#4a3f35' : null, weapon: ['axe', 'club', 'rustsword'][i % 3], width: 1.1, ...o });

export const ETYPES = {
  dummy: { hp: 26, radius: 0.45, static: true, build: () => buildDummyModel(), ruhm: 0, name: 'Übungspuppe' },
  chicken: { hp: 1, radius: 0.3, speed: 4.0, flee: true, build: () => new Chicken(Math.random() < 0.3 ? '#b9773a' : '#f3efe6'), passive: true, scale: 1, ruhm: 0 },
  sheep: { hp: 1, radius: 0.5, speed: 1.2, wander: true, build: sheep, passive: true, noHit: true, scale: 1, ruhm: 0 },
  kid: { hp: 48, dmg: 3, radius: 0.3, speed: 3.6, range: 1.2, windup: 0.6, cd: 1.6, build: () => new Humanoid({ skin: '#e8b996', hair: '#8a5a2a', hairStyle: 'short', tunic: '#a07a3a', pants: '#5a4a38', headRatio: 0.19, weapon: 'woodsword', width: 0.95 }), scale: 1.2, name: 'Bjørn', yields: true, ruhm: 0, aggro: 30, human: true },
  fox: { runsAway: true, hp: 55, dmg: 4, radius: 0.35, speed: 4.6, range: 1.0, windup: 0.6, cd: 1.6, build: fox, scale: 1, name: 'Fuchs', ruhm: 5, aggro: 18, quad: true },
  wolf: { hp: 70, dmg: 9, radius: 0.5, speed: 5.4, range: 1.3, windup: 0.5, cd: 1.7, build: () => wolf(), scale: 1, name: 'Wolf', ruhm: 6, aggro: 22, quad: true, howl: true },
  boar: { hp: 520, dmg: 20, radius: 1.0, speed: 4.2, range: 1.9, windup: 0.6, cd: 1.6, build: boar, scale: 1, name: 'Grimborst, der Keiler', ruhm: 0, aggro: 26, quad: true, boss: true, charge: true },
  bear: { hp: 750, dmg: 20, radius: 1.2, speed: 4.6, range: 2.4, windup: 0.6, cd: 1.6, build: bear, scale: 1, name: 'Der Bär von Myrkskog', ruhm: 0, aggro: 26, quad: true, boss: true, slam: true },
  bandit: { hp: 100, dmg: 13, radius: 0.45, speed: 4.5, range: 1.0, windup: 0.55, cd: 1.5, build: (i) => bandit(i), scale: 1.82, name: 'Räuber', ruhm: 10, aggro: 22, human: true, block: 0.2 },
  archer: { hp: 70, dmg: 11, radius: 0.45, speed: 4.3, range: 16, windup: 1.0, cd: 2.4, build: (i) => bandit(i, { weapon: null, bow: true, hood: '#3f4a33' }), scale: 1.78, name: 'Räuber-Schütze', ruhm: 10, aggro: 26, human: true, ranged: true },
  ulfgar: { hp: 1000, dmg: 22, radius: 0.7, speed: 4.6, range: 1.2, windup: 0.5, cd: 1.1, build: () => new Humanoid({ skin: '#d9a582', hair: '#b5432a', beard: true, longBeard: true, hairStyle: 'long', tunic: '#5a2e24', pants: '#2e2620', armor: 'leather', cloak: '#3b2a1e', fur: '#5a3e2a', weapon: 'bigaxe', width: 1.45 }), scale: 2.15, name: 'Ulfgar Blutbart', ruhm: 0, aggro: 30, human: true, boss: true, leap: true, combo: true, summon: 'bandit' },
  warrior: { hp: 190, dmg: 20, radius: 0.5, speed: 4.7, range: 1.1, windup: 0.5, cd: 1.4, build: (i) => new Humanoid({ skin: ['#e0b090', '#d6a580'][i % 2], hair: '#26201c', beard: true, hairStyle: 'short', tunic: '#2b2b2b', pants: '#1f1f1f', armor: i % 2 ? 'mail' : 'leather', helmet: 'steel', shield: '#1b1b1b', shield2: '#8a1f1f', weapon: i % 2 ? 'axe' : 'sword', width: 1.2 }), scale: 1.88, name: 'Krieger von Svartøy', ruhm: 14, aggro: 24, human: true, block: 0.45 },
  warcher: { hp: 110, dmg: 16, radius: 0.45, speed: 4.4, range: 18, windup: 0.95, cd: 2.2, build: (i) => new Humanoid({ skin: '#e0b090', hair: '#26201c', hairStyle: 'short', beard: i % 2 === 0, tunic: '#2b2b2b', pants: '#1f1f1f', armor: 'leather', helmet: 'steel', bow: true, width: 1.1 }), scale: 1.84, name: 'Bogenschütze von Svartøy', ruhm: 14, aggro: 28, human: true, ranged: true },
  hrafn: { hp: 1600, dmg: 26, radius: 0.75, speed: 4.9, range: 1.3, windup: 0.5, cd: 1.0, build: () => new Humanoid({ skin: '#d9b096', hair: '#151515', beard: true, hairStyle: 'long', tunic: '#1b1b1b', pants: '#111', armor: 'mail', helmet: 'raven', cloak: '#121212', fur: '#2b2b2b', weapon: 'bigaxe', shield: '#121212', shield2: '#6b1515', width: 1.5 }), scale: 2.2, name: 'Jarl Hrafn der Schwarze', ruhm: 0, aggro: 30, human: true, boss: true, spin: true, combo: true, summon: 'warrior', block: 0.25 },
  draugr: { hp: 300, dmg: 28, radius: 0.5, speed: 3.9, range: 1.1, windup: 0.6, cd: 1.6, build: (i) => new Humanoid({ skin: '#8fa59a', hair: '#cfd6d2', hairStyle: i % 2 ? 'long' : 'bald', beard: i % 2 === 0, beardColor: '#bfc8c4', tunic: '#3e4a4a', pants: '#2c3434', armor: i % 3 === 0 ? 'mail' : null, helmet: i % 2 ? 'rust' : null, glowEyes: true, weapon: i % 3 === 1 ? 'spear' : 'rustsword', width: 1.1 }), scale: 1.95, name: 'Draugr', ruhm: 16, aggro: 24, human: true, undead: true },
  giant: { hp: 4200, dmg: 44, radius: 2.2, speed: 3.4, range: 3.2, windup: 1.0, cd: 1.4, build: () => new Humanoid({ skin: '#a9c6d8', hair: '#f1f4f6', beard: true, longBeard: true, beardColor: '#f4f7f9', hairStyle: 'long', tunic: '#5f6f7a', pants: '#4a5560', fur: '#e8edf0', cloak: '#8796a3', bracers: '#e8edf0', weapon: 'club', glowEyes: true, width: 1.55, headRatio: 0.15 }), scale: 7.5, name: 'Hrimthurs, der Frostriese', ruhm: 0, aggro: 40, human: true, boss: true, giant: true },
};
function buildDummyModel() {
  const d = buildDummy();
  return { root: d.g, top: d.top, M: d.M, setHeight() {}, flash: (c, k) => d.M.flash(c, k), update() {}, dispose: () => d.M.dispose() };
}

// ================= Gegner =================
let EID = 0;
export class Enemy {
  constructor(G, type, x, z, o = {}) {
    this.G = G; this.type = type; this.cfg = { ...ETYPES[type], ...(o.cfg || {}) };
    const c = this.cfg; this.id = ++EID;
    this.tag = o.tag || type; this.variant = o.variant ?? Math.floor(Math.random() * 5);
    this.pos = new THREE.Vector3(x, heightAt(x, z), z); this.home = this.pos.clone(); this.vel = new THREE.Vector3();
    this.yaw = o.yaw ?? Math.random() * 6.28;
    this.maxHp = this.hp = Math.round(c.hp * (o.hpMul || 1));
    this.radius = c.radius; this.alive = true; this.passive = !!c.passive; this.noHit = !!c.noHit;
    this.state = c.static ? 'static' : 'idle'; this.st = 0; this.cd = 1 + Math.random(); this.stunT = 0; this.hurtT = 0; this.deadT = 0;
    this.aggro = o.aggro ?? c.aggro ?? 20; this.leash = o.leash ?? 45; this.alert = !!o.alert;
    this.model = c.build(this.variant);
    this.model.setHeight(c.scale || 1);
    this.h = c.scale || 1;
    G.scene.add(this.model.root);
    this.flashT = 0; this.windRing = null; this.blocking = 0; this.phase2 = false; this.summoned = 0; this.tiredT = 0;
    this.wanderT = 0; this.wanderTo = null; this.act = null; this.comboN = 0;
    this.ruhm = o.ruhm ?? c.ruhm ?? 0; this.dropFood = o.dropFood ?? (!c.boss && !c.passive && Math.random() < 0.3);
    this.sync();
  }
  get isBoss() { return !!this.cfg.boss; }
  aimPoint() { return V2.copy(this.pos).setY(this.pos.y + this.h * (this.cfg.quad ? 0.5 : 0.6)); }
  sync() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  stun(t) { if (this.cfg.giant) t *= 0.4; this.stunT = t; this.cancelAct(); this.G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h + 0.3), 'Benommen!', 'stun'); }
  clearRing() { if (this.windRing) { this.windRing.done = true; this.windRing = null; } }
  cancelAct() { if (this.act) { if (this.act.trail) this.act.trail.end(); this.act = null; this.G.attackTokens = Math.max(0, this.G.attackTokens - 1); } this.jump = 0; this.clearRing(); }
  damage(amount, from, o = {}) {
    const G = this.G, c = this.cfg;
    if (!this.alive) return;
    if (this.passive && this.type === 'chicken') return;
    // Trefferpunkt: auf der Seite, von der der Schlag kommt
    let hx = 0, hz = 0;
    if (from && from.pos) { const dx = from.pos.x - this.pos.x, dz = from.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1; hx = dx / d; hz = dz / d; }
    const hp = V2.set(this.pos.x + hx * this.radius * 0.8, this.pos.y + this.h * (c.quad ? 0.4 : c.giant ? 0.45 : 0.6), this.pos.z + hz * this.radius * 0.8).clone();
    this.lastHit = { x: -hx, z: -hz, heavy: !!o.heavy, player: from === G.player || (from && from.owner === 'player') };
    // Blocken
    if (this.blocking > 0 && !o.heavy && from) {
      const dx = from.pos.x - this.pos.x, dz = from.pos.z - this.pos.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw)) / d > 0.3) {
        G.snd.clang(); G.fx.sparkle(V.copy(this.pos).setY(this.pos.y + this.h * 0.6), '#ffffff', 8);
        G.fx.impact(hp, '#ffffff', 1); G.fx.sparks(hp, '#fff2c0', 14, 7, D.set(hx, 0.3, hz));
        G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h), 'Geblockt', 'dodge');
        amount *= 0.25;
      }
    } else if (this.blocking > 0 && o.heavy) { this.blocking = 0; this.stun(0.8); G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h + 0.5), 'Deckung gebrochen!', 'stun'); }
    // Schwierigkeit; erschöpfte Bosse nehmen mehr Schaden
    amount *= dk(G).dmgOut * (c.boss && this.tiredT > 0 ? 1.3 : 1);
    const dmg = Math.max(1, Math.round(amount));
    this.hp -= dmg;
    G.player.rage = Math.min(100, G.player.rage + dmg * 0.25 * (G.player.berserk > 0 ? 0 : 1));
    G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h * (c.quad ? 0.8 : 1)), String(dmg), o.heavy ? 'crit' : '');
    const col = c.undead ? '#9ff3ff' : c.static ? '#d9c08a' : '#ffd8a0';
    G.fx.burst(hp, col, o.heavy ? 10 : 5, 3, 0.07, 0.35, 2);
    G.fx.impact(hp, c.undead ? '#bff8ff' : '#fff4dc', (o.heavy ? 1.5 : 1.05) * (c.giant ? 2.2 : c.boss ? 1.3 : 1));
    G.fx.sparks(hp, c.undead ? '#9ff3ff' : c.static ? '#e8d6a8' : '#ffe2a0', o.heavy ? 16 : 9, o.heavy ? 9 : 6, D.set(-hx, 0.25, -hz));
    G.snd.hit(o.heavy);
    this.flashT = 0.12; this.alert = true;
    if (!c.static && !c.boss) { this.hurtT = 0.25; if (o.heavy || Math.random() < 0.35) this.cancelAct(); }
    if (o.knock && from && !c.static) {
      const k = o.knock / (c.boss ? 4 : 1);
      const dx = this.pos.x - from.pos.x, dz = this.pos.z - from.pos.z, d = Math.hypot(dx, dz) || 1;
      this.vel.x += (dx / d) * k; this.vel.z += (dz / d) * k;
    }
    if (c.static) this.model.top && (this.wobble = 0.5);
    if (this.hp <= 0) this.die();
    else {
      // Bosse taumeln bei zwei Dritteln und einem Drittel: Zeit zum Durchatmen
      if (c.boss) { const f = this.hp / this.maxHp; if (!this.ph1 && f < 0.66) { this.ph1 = true; this.stagger(1); } else if (!this.ph2 && f < 0.33) { this.ph2 = true; this.stagger(2); } }
      G.emit('hurt', this);
    }
  }
  // Boss taumelt: kurze Pause, Essen auf Leicht (beide Male) und Normal (zweites Mal)
  stagger(n) {
    const G = this.G;
    this.cancelAct(); this.tiredT = 0; this.stunT = (this.cfg.giant ? 1.8 : 1.4) * dk(G).tire; this.vel.set(0, 0, 0); this.jump = 0;
    G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h + 0.4), 'Taumelt!', 'stun');
    G.fx.shake = Math.max(G.fx.shake, 0.3); G.snd.thud();
    if (dk(G).food >= (n === 1 ? 2 : 1)) {
      const P = G.player, a = Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
      G.spawnFood(P.pos.x + Math.sin(a) * 2.5, P.pos.z + Math.cos(a) * 2.5);
    }
    G.emit('stagger', this);
  }
  // Verschnaufpause nach großen Angriffen und nach jeder Kombo: das Fenster zum Zuschlagen
  tire(t) {
    if (!this.cfg.boss) return;
    t *= dk(this.G).tire * (this.phase2 ? 0.8 : 1);
    this.tiredT = t; this.cd = Math.max(this.cd, t);
    this.G.fx.number(V.copy(this.pos).setY(this.pos.y + this.h + 0.3), 'Erschöpft!', 'stun');
  }
  die() {
    const G = this.G, c = this.cfg;
    if (c.yields) { this.cancelAct(); this.hp = 1; this.alive = false; this.yielded = true; this.state = 'yield'; G.emit('kill', this); return; }
    if (c.runsAway) { this.cancelAct(); this.alive = false; this.state = 'runaway'; this.deadT = 0; if (this.ruhm > 0) G.addRuhm(this.ruhm, null, this.pos); G.emit('kill', this); return; }
    this.cancelAct(); this.alive = false; this.state = 'dead'; this.deadT = 0; this.model.flash(WHITE, 0);
    // Wucht des letzten Schlags: der Körper rutscht noch ein Stück
    if (!c.static) { const L = this.lastHit, k = c.boss ? 1.5 : L && L.heavy ? 7 : 4.5; if (L) { this.vel.x += L.x * k; this.vel.z += L.z * k; } }
    if (c.boss) {
      G.slowmo(1.7, 0.22); G.fx.kick = 1; G.fx.shake = Math.max(G.fx.shake, 0.5);
      G.fx.impact(V.copy(this.pos).setY(this.pos.y + this.h * 0.6), '#fff4dc', c.giant ? 6 : 3);
      G.fx.shock(this.pos.x, this.pos.y, this.pos.z, c.giant ? 14 : 6, '#fff6dc', 0.7);
    } else if (this.lastHit && this.lastHit.player && !c.passive) G.stop(0.09);
    if (this.ruhm > 0) G.addRuhm(this.ruhm, null, this.pos);
    if (this.dropFood) G.spawnFood(this.pos.x, this.pos.z);
    G.stats.kills++;
    G.emit('kill', this);
  }
  faceTo(x, z, dt, rate = 8) { const ty = Math.atan2(x - this.pos.x, z - this.pos.z); this.yaw += angDiff(this.yaw, ty) * Math.min(1, dt * rate); }
  moveToward(x, z, sp, dt) {
    const dx = x - this.pos.x, dz = z - this.pos.z, d = Math.hypot(dx, dz);
    if (d < 0.01) return;
    this.vel.x = lerp(this.vel.x, (dx / d) * sp, Math.min(1, dt * 6)); this.vel.z = lerp(this.vel.z, (dz / d) * sp, Math.min(1, dt * 6));
  }
  startAttack(kind, wind, extra = {}) {
    // Ausholen nach Schwierigkeit; Bosse holen immer deutlich sichtbar aus
    wind *= dk(this.G).wind;
    if (this.cfg.boss) wind = Math.max(wind, 0.55 * dk(this.G).wind);
    this.act = { kind, t: 0, wind, hit: false, ...extra };
    this.G.attackTokens++;
  }
  update(dt) {
    const G = this.G, c = this.cfg, P = G.player;
    this.flashT = Math.max(0, this.flashT - dt); this.hurtT = Math.max(0, this.hurtT - dt);
    // gefangen: zappelt über Amys Kopf, dann ab in den Stall
    if (this.carry > 0) {
      this.carry -= dt;
      const k = Math.min(1, (0.9 - this.carry) / 0.25);
      this.pos.set(P.pos.x, P.pos.y + P.h * (0.55 + 0.5 * k) + Math.sin(G.time * 20) * 0.03, P.pos.z);
      this.yaw = P.yaw + Math.sin(G.time * 9) * 0.5;
      this.model.update(dt, { speed: 3, carried: true }); this.sync();
      if (this.carry <= 0 && this.onCarried) { const f = this.onCarried; this.onCarried = null; f(this); }
      return;
    }
    if (this.state === 'dead') {
      this.deadT += dt;
      if (c.static) { this.model.root.rotation.z = Math.min(1.45, this.model.root.rotation.z + dt * 5); this.model.root.position.y = this.pos.y + Math.sin(this.model.root.rotation.z) * 0.15; }
      else {
        if (this.vel.x * this.vel.x + this.vel.z * this.vel.z > 0.01) {
          const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
          if (G.world.walkable(nx, nz)) { this.pos.x = nx; this.pos.z = nz; G.world.col.resolve(this.pos, this.radius * 0.6); }
          this.vel.multiplyScalar(Math.max(0, 1 - dt * 5));
          this.pos.y = heightAt(this.pos.x, this.pos.z);
        }
        this.model.root.position.set(this.pos.x, this.pos.y, this.pos.z);
      }
      if (this.deadT > 2.5) { if (c.static) this.model.root.position.y -= dt * 0.6 * this.h; else this.model.root.position.y = this.pos.y - (this.deadT - 2.5) * 0.6 * this.h; }
      this.model.update(dt, { dead: Math.min(1, this.deadT * 1.6) });
      if (this.deadT > 4.5) this.remove = true;
      return;
    }
    if (this.state === 'runaway') {
      this.deadT += dt;
      const P = G.player, a = Math.atan2(this.pos.x - P.pos.x, this.pos.z - P.pos.z);
      this.yaw += angDiff(this.yaw, a) * Math.min(1, dt * 8);
      this.pos.x += Math.sin(this.yaw) * 7 * dt; this.pos.z += Math.cos(this.yaw) * 7 * dt; this.pos.y = heightAt(this.pos.x, this.pos.z);
      this.model.update(dt, { speed: 7 }); this.sync();
      if (this.deadT > 2.5) { this.model.root.scale.multiplyScalar(0.9); }
      if (this.deadT > 3.2) this.remove = true;
      return;
    }
    if (this.state === 'yield') { this.model.update(dt, { speed: 0, action: null, hurt: 0.5 }); this.sync(); return; }
    if (this.state === 'static') {
      if (this.wobble) { this.wobble = Math.max(0, this.wobble - dt); this.model.top.rotation.z = Math.sin(this.wobble * 30) * this.wobble * 0.5; }
      this.model.flash(WHITE, this.flashT > 0 ? 0.8 : 0);
      return;
    }
    const dxp = P.pos.x - this.pos.x, dzp = P.pos.z - this.pos.z, dp = Math.hypot(dxp, dzp);
    let speed = 0, action = null, at = 0;
    if (this.stunT > 0) { this.stunT -= dt; this.vel.multiplyScalar(Math.max(0, 1 - dt * 8)); }
    else if (this.tiredT > 0) {
      this.tiredT -= dt; this.vel.multiplyScalar(Math.max(0, 1 - dt * 8)); this.faceTo(P.pos.x, P.pos.z, dt, 1.5);
      this.puffT = (this.puffT || 0) - dt;
      if (this.puffT <= 0) { this.puffT = 0.45; G.fx.burst(V.set(this.pos.x + Math.sin(this.yaw) * this.radius, this.pos.y + this.h * (c.quad ? 0.6 : 0.9), this.pos.z + Math.cos(this.yaw) * this.radius), '#e8eef2', 3, 0.8, 0.06 + this.h * 0.02, 0.6, 0.4, 1); }
    }
    else if (c.flee) speed = this.updateFlee(dt, dp, dxp, dzp);
    else if (c.wander) speed = this.updateWander(dt);
    else if (P.dead || G.lockInput) { this.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); this.cancelAct(); }
    else {
      if (!this.alert && dp < this.aggro && !P.hidden) { this.alert = true; if (c.howl) G.snd.howl(); }
      if (this.alert) {
        const hd = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
        if (hd > this.leash && dp > this.aggro * 1.3 && !c.boss) { this.alert = false; }
      }
      if (this.act) { const r = this.updateAttack(dt, dp, dxp, dzp); action = r.action; at = r.at; }
      else if (this.alert) {
        this.cd -= dt;
        this.blocking = Math.max(0, this.blocking - dt);
        const reach = this.reach();
        if (c.ranged) {
          speed = this.updateRanged(dt, dp, dxp, dzp);
        } else {
          const ideal = reach * 0.85;
          if (dp > ideal) { this.moveToward(P.pos.x, P.pos.z, c.speed * (this.phase2 ? 1.2 : 1), dt); }
          else { this.vel.multiplyScalar(Math.max(0, 1 - dt * 8)); }
          this.faceTo(P.pos.x, P.pos.z, dt);
          this.chooseAttack(dp, reach);
        }
      } else {
        // zurück nach Hause / umherstreifen
        const hd = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
        if (hd > 3) { this.moveToward(this.home.x, this.home.z, c.speed * 0.6, dt); this.faceTo(this.home.x, this.home.z, dt, 4); if (this.hp < this.maxHp) this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.2 * dt); }
        else { this.vel.multiplyScalar(Math.max(0, 1 - dt * 5)); speed = 0; }
      }
    }
    // Bewegung anwenden
    const nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (G.world.walkable(nx, nz)) { this.pos.x = nx; this.pos.z = nz; }
    const blocked = G.world.col.resolve(this.pos, this.radius * 0.8);
    if (blocked && this.act && this.act.kind === 'charge' && this.act.t > this.act.wind + 0.15) { this.stun(2.2); G.fx.shake = 0.4; G.snd.thud(); G.ui.toast(c.name.split(',')[0] + ' ist gegen ein Hindernis gekracht!'); }
    // Abstand zu anderen
    for (const o of G.enemies) {
      if (o === this || !o.alive || o.cfg.static) continue;
      const dx = this.pos.x - o.pos.x, dz = this.pos.z - o.pos.z, d = Math.hypot(dx, dz), m = this.radius + o.radius;
      if (d < m && d > 0.001) { const k = (m - d) * 0.5; this.pos.x += (dx / d) * k; this.pos.z += (dz / d) * k; }
    }
    if (!this.passive) {
      const dx = this.pos.x - P.pos.x, dz = this.pos.z - P.pos.z, d = Math.hypot(dx, dz), m = this.radius + P.radius;
      if (d < m && d > 0.001) { const k = m - d; this.pos.x += (dx / d) * k * 0.6; this.pos.z += (dz / d) * k * 0.6; P.pos.x -= (dx / d) * k * 0.4; P.pos.z -= (dz / d) * k * 0.4; }
    }
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    if (this.jump) { this.pos.y += this.jump; }
    if (!speed) speed = Math.hypot(this.vel.x, this.vel.z);
    if (this.act && !action) { action = this.act.anim; at = this.act.at || 0; }
    const flash = this.flashT > 0 ? 0.6 : this.act && this.act.t < this.act.wind ? 0.35 + Math.sin(this.act.t * 25) * 0.25 : 0;
    this.model.flash(this.flashT > 0 ? WHITE : RED, flash);
    const look = this.alert && !P.dead && dp < 25 ? LOOK.copy(P.pos).setY(P.pos.y + P.h * 0.85) : null;
    const tired = this.tiredT > 0 ? 0.35 + Math.sin(G.time * 5) * 0.12 : this.stunT > 0 && c.boss ? 0.7 : 0;
    this.model.update(dt, { speed, action, at, hurt: this.hurtT > 0 ? this.hurtT / 0.25 : tired, block: this.blocking > 0 ? 1 : 0, combat: this.alert, look });
    this.sync();
    if (this.act && this.act.trail && this.act.trail.open && this.model.weaponEdge && this.model.weaponEdge(T1, T2)) this.act.trail.add(T1, T2);
    // schwere Schritte
    if (this.model.stepped && (c.giant || (c.boss && speed > 6))) {
      const k = c.giant ? 0.28 : 0.1, fall = c.giant ? Math.max(0, 1 - dp / 40) : Math.max(0, 1 - dp / 20);
      if (fall > 0) G.fx.shake = Math.max(G.fx.shake, k * fall);
      if (c.giant) { G.snd.thud(); G.fx.dust(V.copy(this.pos).setY(this.pos.y + 0.2), 8, '#e8eef2'); }
      else G.fx.dust(V.copy(this.pos).setY(this.pos.y + 0.1), 3);
    }
  }
  reach() { return this.radius + (this.cfg.range || 1) + (this.model.reach || 0) * this.h * 0.8 + 0.2; }
  chooseAttack(dp, reach) {
    const G = this.G, c = this.cfg, P = G.player;
    if (this.cd > 0) return;
    const tokens = c.boss ? 99 : this.G.maxTokens;
    if (G.attackTokens >= tokens) return;
    const w = c.windup * (this.phase2 ? 0.8 : 1);
    // Bosse
    if (c.giant) {
      const r = Math.random();
      if (dp < 7 && r < 0.45) { this.startAttack('stomp', 1.3, { anim: 'heavy', dur: 0.6 }); this.windRing = G.fx.ring(this.pos.x, this.pos.y, this.pos.z, 7.5, this.act.wind); }
      else if (dp < 11 && r < 0.85) { this.startAttack('sweep', 1.1, { anim: 'light1', dur: 0.6 }); const fx = this.pos.x + Math.sin(this.yaw) * 5, fz = this.pos.z + Math.cos(this.yaw) * 5; this.windRing = G.fx.ring(fx, heightAt(fx, fz), fz, 6, this.act.wind); this.act.cx = fx; this.act.cz = fz; }
      else { const tx = P.pos.x + P.vel.x * 0.6, tz = P.pos.z + P.vel.z * 0.6; this.startAttack('boulder', 0.9, { anim: 'throw', dur: 0.5, tx, tz }); }
      return;
    }
    if (c.charge && dp > 5 && dp < 22 && Math.random() < 0.6) { this.startAttack('charge', 0.9, { anim: 'paw', dur: 1.3 }); return; }
    if (c.slam && dp < reach + 1.5 && Math.random() < 0.4) { this.startAttack('slam', 1.1, { anim: 'rear', dur: 0.5 }); this.windRing = G.fx.ring(this.pos.x + Math.sin(this.yaw) * 1.6, this.pos.y, this.pos.z + Math.cos(this.yaw) * 1.6, 3.6, this.act.wind); return; }
    if (c.leap && dp > 5 && dp < 16 && Math.random() < 0.5) { this.startAttack('leap', 0.7, { anim: 'leap', dur: 0.8, tx: P.pos.x, tz: P.pos.z, sx: this.pos.x, sz: this.pos.z }); this.windRing = G.fx.ring(P.pos.x, P.pos.y, P.pos.z, 3.2, this.act.wind + 0.8); return; }
    if (c.spin && dp < reach + 2 && Math.random() < 0.35) { this.startAttack('spin', 0.8, { anim: 'spin', dur: 0.6 }); this.windRing = G.fx.ring(this.pos.x, this.pos.y, this.pos.z, 4, this.act.wind); return; }
    if (dp > reach) return;
    if (c.block && Math.random() < c.block * 0.5) { this.blocking = 1.0 + Math.random(); this.cd = 0.4; return; }
    const anim = c.quad ? 'bite' : c.combo ? ['light1', 'light2', 'light3'][this.comboN % 3] : (['light1', 'light2', 'light3'][Math.floor(Math.random() * 3)]);
    this.startAttack('melee', w, { anim, dur: 0.45 });
    // Bosse zeigen auch beim normalen Schlag, wohin er geht
    if (c.boss) { const r = this.reach(), fx = this.pos.x + Math.sin(this.yaw) * r * 0.55, fz = this.pos.z + Math.cos(this.yaw) * r * 0.55; this.windRing = G.fx.ring(fx, heightAt(fx, fz), fz, r * 0.7, this.act.wind, '#ff8a3a'); }
  }
  updateAttack(dt, dp, dxp, dzp) {
    const G = this.G, c = this.cfg, P = G.player, a = this.act;
    a.t += dt * (this.phase2 ? 1.2 : 1);
    const T = a.wind + a.dur;
    a.at = clamp(a.t / T, 0, 1);
    if (a.kind === 'melee') {
      if (a.t < a.wind) this.faceTo(P.pos.x, P.pos.z, dt, 6);
      // Animationszeit: Windup bis 0.4, Schlag bei 0.55
      a.at = a.t < a.wind ? (a.t / a.wind) * 0.4 : 0.4 + ((a.t - a.wind) / a.dur) * 0.6;
      if (c.quad) a.at = a.t < a.wind ? (a.t / a.wind) * 0.45 : 0.45 + ((a.t - a.wind) / a.dur) * 0.55;
      this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
      if (!a.hit && a.t >= a.wind + a.dur * 0.2) {
        a.hit = true;
        const fwdx = Math.sin(this.yaw), fwdz = Math.cos(this.yaw);
        this.vel.x += fwdx * 3; this.vel.z += fwdz * 3;
        G.snd.swing(false);
        if (dp - P.radius < this.reach() + 0.25 && (dxp * fwdx + dzp * fwdz) / (dp || 1) > 0.2) P.damage(c.dmg * (0.9 + Math.random() * 0.2), this, { knock: 3 });
      }
      if (!c.quad) { if (a.at >= 0.38 && a.at <= 0.74 && !a.trail) a.trail = G.fx.trail('#ffb4a4', 0.15); else if (a.trail && a.at > 0.74) a.trail.end(); }
      if (a.t >= T) { this.endAttack(c.cd * (0.7 + Math.random() * 0.6)); if (c.combo && ++this.comboN % 3 !== 0) this.cd = 0.15 * dk(G).cd; else if (c.combo) this.tire(1.4); }
      return { action: a.anim, at: a.at };
    }
    if (a.kind === 'charge') {
      if (a.t < a.wind) { this.faceTo(P.pos.x, P.pos.z, dt, 10); this.vel.multiplyScalar(0.8); return { action: 'paw', at: 0 }; }
      if (!a.dir) { a.dir = [Math.sin(this.yaw), Math.cos(this.yaw)]; G.snd.roar(); }
      this.vel.x = a.dir[0] * 15; this.vel.z = a.dir[1] * 15;
      if (!a.hit && dp < this.radius + P.radius + 0.6) { a.hit = true; P.damage(c.dmg * 1.1, this, { knock: 9 }); }
      if (a.t > T) { this.endAttack(c.cd); this.vel.multiplyScalar(0.2); this.tire(1.2); }
      G.fx.dust(V.set(this.pos.x, this.pos.y + 0.1, this.pos.z), 1);
      return { action: 'charge', at: 0 };
    }
    if (a.kind === 'slam') {
      if (a.t < a.wind) { this.vel.multiplyScalar(0.8); return { action: 'rear', at: (a.t / a.wind) * 0.55 }; }
      if (!a.hit) {
        a.hit = true; this.clearRing(); G.snd.thud(); G.fx.shake = 0.5;
        const cx = this.pos.x + Math.sin(this.yaw) * 1.6, cz = this.pos.z + Math.cos(this.yaw) * 1.6;
        G.fx.dust(V.set(cx, this.pos.y + 0.2, cz), 24); G.fx.shock(cx, this.pos.y, cz, 3.8, '#ffe0c0', 0.45);
        if (Math.hypot(P.pos.x - cx, P.pos.z - cz) < 3.6 + P.radius) P.damage(c.dmg * 1.5, this, { knock: 7, aoe: true });
      }
      if (a.t >= T) { this.endAttack(c.cd * 1.2); this.tire(1.0); }
      return { action: 'rear', at: 0.55 + ((a.t - a.wind) / a.dur) * 0.45 };
    }
    if (a.kind === 'leap') {
      if (a.t < a.wind) { this.faceTo(a.tx, a.tz, dt, 10); this.vel.multiplyScalar(0.7); return { action: 'leap', at: (a.t / a.wind) * 0.5 }; }
      const k = clamp((a.t - a.wind) / a.dur, 0, 1);
      this.pos.x = lerp(a.sx, a.tx, ease(k)); this.pos.z = lerp(a.sz, a.tz, ease(k)); this.vel.set(0, 0, 0);
      this.jump = Math.sin(k * Math.PI) * 3.5;
      if (k >= 1 && !a.hit) {
        a.hit = true; this.jump = 0; this.clearRing(); G.snd.thud(); G.fx.shake = 0.6;
        G.fx.dust(V.set(a.tx, heightAt(a.tx, a.tz) + 0.2, a.tz), 30); G.fx.shock(a.tx, heightAt(a.tx, a.tz), a.tz, 3.4, '#ffe0c0', 0.45);
        if (Math.hypot(P.pos.x - a.tx, P.pos.z - a.tz) < 3.2 + P.radius) P.damage(c.dmg * 1.3, this, { knock: 8, aoe: true });
      }
      if (k >= 1 && a.t > T + 0.4) { this.jump = 0; this.endAttack(c.cd * 1.3); this.tire(1.1); }
      return { action: 'leap', at: 0.5 + k * 0.5 };
    }
    if (a.kind === 'spin') {
      if (a.t < a.wind) { this.vel.multiplyScalar(0.8); return { action: 'spin', at: (a.t / a.wind) * 0.4 }; }
      if (!a.hit) {
        a.hit = true; this.clearRing(); G.snd.swing(true);
        G.fx.shock(this.pos.x, this.pos.y, this.pos.z, 4.2, '#ff9a8a', 0.4);
        if (dp < 4 + P.radius) P.damage(c.dmg * 1.2, this, { knock: 7, aoe: true });
      }
      if (!a.trail) a.trail = G.fx.trail('#ff9a8a', 0.22);
      if (a.t >= T) { this.endAttack(c.cd); this.tire(1.0); }
      return { action: 'spin', at: 0.4 + ((a.t - a.wind) / a.dur) * 0.6 };
    }
    if (a.kind === 'stomp' || a.kind === 'sweep') {
      if (a.t < a.wind) { if (a.kind === 'sweep') this.faceTo(P.pos.x, P.pos.z, dt, 1.5); this.vel.multiplyScalar(0.8); return { action: a.anim, at: (a.t / a.wind) * 0.45 }; }
      if (!a.hit) {
        a.hit = true; this.clearRing(); G.snd.thud(); G.fx.shake = 0.8;
        const cx = a.kind === 'stomp' ? this.pos.x : a.cx, cz = a.kind === 'stomp' ? this.pos.z : a.cz, r = a.kind === 'stomp' ? 7.5 : 6;
        G.fx.dust(V.set(cx, heightAt(cx, cz) + 0.3, cz), 40, '#dfe8f0'); G.fx.shock(cx, heightAt(cx, cz), cz, r, '#eaf4ff', 0.55);
        if (Math.hypot(P.pos.x - cx, P.pos.z - cz) < r + P.radius) P.damage(c.dmg * (a.kind === 'stomp' ? 1 : 0.9), this, { knock: 10, aoe: true });
      }
      if (a.t >= T) { this.endAttack(c.cd * (this.phase2 ? 0.7 : 1)); this.tire(0.9); }
      return { action: a.anim, at: 0.45 + ((a.t - a.wind) / a.dur) * 0.55 };
    }
    if (a.kind === 'boulder') {
      if (a.t < a.wind) { this.faceTo(P.pos.x, P.pos.z, dt, 4); return { action: 'throw', at: (a.t / a.wind) * 0.45 }; }
      if (!a.hit) {
        a.hit = true;
        const start = V.set(this.pos.x + Math.sin(this.yaw) * 2, this.pos.y + this.h * 0.95, this.pos.z + Math.cos(this.yaw) * 2).clone();
        const ty = heightAt(a.tx, a.tz), T2 = 1.3, g = 14;
        const vel = new THREE.Vector3((a.tx - start.x) / T2, (ty - start.y + 0.5 * g * T2 * T2) / T2, (a.tz - start.z) / T2);
        const ring = G.fx.ring(a.tx, ty, a.tz, 3.4, T2);
        G.projectiles.push(new Projectile(G, 'boulder', start, vel, { owner: 'enemy', dmg: c.dmg * 0.9, grav: g, aoe: 3.4, ring, from: this }));
      }
      if (a.t >= T) this.endAttack(c.cd);
      return { action: 'throw', at: 0.45 + ((a.t - a.wind) / a.dur) * 0.55 };
    }
    if (a.kind === 'shoot') {
      this.faceTo(P.pos.x, P.pos.z, dt, 6); this.vel.multiplyScalar(Math.max(0, 1 - dt * 8));
      if (!a.hit && a.t >= a.wind) {
        a.hit = true; G.snd.arrow();
        const start = V.set(this.pos.x + Math.sin(this.yaw) * 0.5, this.pos.y + this.h * 0.8, this.pos.z + Math.cos(this.yaw) * 0.5).clone();
        const lead = dp / 28;
        const tgt = new THREE.Vector3(P.pos.x + P.vel.x * lead, P.pos.y + P.h * 0.6, P.pos.z + P.vel.z * lead);
        const vel = tgt.sub(start); const L = vel.length(); vel.normalize().multiplyScalar(28); vel.y += L * 0.08;
        G.projectiles.push(new Projectile(G, 'arrow', start, vel, { owner: 'enemy', dmg: c.dmg, grav: 4.5, from: this }));
      }
      if (a.t >= T) this.endAttack(c.cd * (0.8 + Math.random() * 0.5));
      return { action: 'shoot', at: clamp(a.t / a.wind, 0, 1) * 0.85 + (a.hit ? 0.1 : 0) };
    }
    this.endAttack(1);
    return { action: null, at: 0 };
  }
  endAttack(cd) { if (this.act && this.act.trail) this.act.trail.end(); this.act = null; this.cd = cd * dk(this.G).cd; this.G.attackTokens = Math.max(0, this.G.attackTokens - 1); this.clearRing(); }
  updateRanged(dt, dp, dxp, dzp) {
    const G = this.G, c = this.cfg, P = G.player;
    this.faceTo(P.pos.x, P.pos.z, dt, 6);
    let sp = 0;
    if (dp < 7) { this.moveToward(this.pos.x - dxp, this.pos.z - dzp, c.speed * 0.9, dt); sp = c.speed; }
    else if (dp > 17) { this.moveToward(P.pos.x, P.pos.z, c.speed, dt); sp = c.speed; }
    else {
      const side = (this.id % 2 ? 1 : -1);
      this.moveToward(this.pos.x + dzp * side, this.pos.z - dxp * side, c.speed * 0.35, dt);
      if (this.cd <= 0 && G.attackTokens < G.maxTokens + 1) this.startAttack('shoot', c.windup, { anim: 'shoot', dur: 0.35 });
    }
    return sp;
  }
  updateFlee(dt, dp, dxp, dzp) {
    const c = this.cfg, G = this.G;
    this.st -= dt;
    let sp = 0;
    if (this.caught) { this.vel.set(0, 0, 0); return 0; }
    // Hühner werden müde: nach kurzer Flucht bleiben sie japsend stehen und lassen sich fangen
    this.tired = Math.max(0, (this.tired || 0) - dt);
    if (this.tired > 0) { this.fleeT = 0; this.vel.multiplyScalar(Math.max(0, 1 - dt * 6)); this.yaw += angDiff(this.yaw, Math.atan2(dxp, dzp)) * Math.min(1, dt * 4); return 0; }
    if (dp < 6.5 && !G.lockInput) {
      this.fleeT = (this.fleeT || 0) + dt;
      if (this.fleeT > 2.6) { this.tired = 1.6; G.snd.cluck(); G.fx.number(V.copy(this.pos).setY(this.pos.y + 0.7), 'japs!', 'stun'); return 0; }
      // seitlich weg statt geradeaus: so läuft das Huhn quer durchs Bild und versteckt sich nicht hinter Amy
      if (this.st <= 0) { const side = Math.random() < 0.5 ? -1 : 1; this.fleeAng = Math.atan2(-dxp, -dzp) + side * (0.7 + Math.random() * 0.5); this.st = 0.5 + Math.random() * 0.5; if (Math.random() < 0.3) G.snd.cluck(); }
      sp = c.speed * (0.75 + Math.sin(G.time * 3 + this.id) * 0.25);
      this.vel.x = Math.sin(this.fleeAng) * sp; this.vel.z = Math.cos(this.fleeAng) * sp;
      this.yaw += angDiff(this.yaw, this.fleeAng) * Math.min(1, dt * 10);
      // nicht aus dem Dorf laufen
      const d0 = Math.hypot(this.pos.x, this.pos.z);
      if (d0 > 52) { this.fleeAng = Math.atan2(-this.pos.x, -this.pos.z) + (Math.random() - 0.5); }
    } else {
      this.fleeT = Math.max(0, (this.fleeT || 0) - dt * 0.5);
      if (this.st <= 0) { this.st = 1 + Math.random() * 2; this.peck = Math.random() < 0.5; this.wa = Math.random() * 6.28; }
      if (!this.peck) { sp = 0.8; this.vel.x = Math.sin(this.wa) * sp; this.vel.z = Math.cos(this.wa) * sp; this.yaw += angDiff(this.yaw, this.wa) * Math.min(1, dt * 5); }
      else { this.vel.multiplyScalar(0.8); }
    }
    return sp;
  }
  updateWander(dt) {
    this.st -= dt;
    if (this.st <= 0) { this.st = 2 + Math.random() * 4; const a = Math.random() * 6.28, r = Math.random() * 10; this.wanderTo = [this.home.x + Math.cos(a) * r, this.home.z + Math.sin(a) * r]; this.idle = Math.random() < 0.4; }
    if (this.wanderTo && !this.idle) {
      const d = Math.hypot(this.wanderTo[0] - this.pos.x, this.wanderTo[1] - this.pos.z);
      if (d > 0.5) { this.moveToward(this.wanderTo[0], this.wanderTo[1], this.cfg.speed, dt); this.faceTo(this.wanderTo[0], this.wanderTo[1], dt, 3); return this.cfg.speed; }
    }
    this.vel.multiplyScalar(0.8);
    return 0;
  }
  dispose() { this.cancelAct(); this.G.scene.remove(this.model.root); this.model.dispose && this.model.dispose(); }
}

// ================= NPC =================
export class NPC {
  constructor(G, id, name, look, x, z, yaw = 0, o = {}) {
    this.G = G; this.id = id; this.name = name;
    this.model = new Humanoid(look); this.h = o.h || 1.8; this.model.setHeight(this.h);
    this.pos = new THREE.Vector3(x, heightAt(x, z), z); this.yaw = this.baseYaw = yaw;
    this.chatter = o.chatter || []; this.ci = 0; this.talkT = 0; this.action = null; this.at = 0;
    G.scene.add(this.model.root); this.sync();
    this.col = G.world.col.circle(x, z, 0.35);
  }
  moveTo(x, z) { this.pos.set(x, heightAt(x, z), z); this.col.on = false; this.col = this.G.world.col.circle(x, z, 0.35); this.sync(); }
  sync() { this.model.root.position.copy(this.pos); this.model.root.rotation.y = this.yaw; }
  update(dt) {
    const P = this.G.player, d = Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z);
    const ty = d < 6 ? Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) : this.baseYaw;
    this.yaw += angDiff(this.yaw, ty) * Math.min(1, dt * 3);
    if (this.action) { this.at += dt / (this.actDur || 1.2); if (this.at >= 1) { this.action = this.loop ? this.action : null; this.at = 0; } }
    if (this.talkT > 0) { this.talkT -= dt; if (!this.action) { this.action = 'talk'; this.at = 0; this.actDur = 1.2; } }
    this.model.update(dt, { speed: 0, action: this.action, at: this.at, look: d < 6 && P.model ? LOOK.copy(P.pos).setY(P.pos.y + P.h * 0.9) : null });
    this.sync();
  }
  play(a, dur = 1.2, loop = false) { this.action = a; this.at = 0; this.actDur = dur; this.loop = loop; }
  dispose() { this.G.scene.remove(this.model.root); this.model.dispose(); this.col.on = false; }
}

// ================= Geschosse =================
export class Projectile {
  constructor(G, kind, pos, vel, o) {
    this.G = G; this.kind = kind; this.pos = pos.clone(); this.vel = vel.clone(); this.o = o; this.life = 4; this.alive = true;
    const g = new THREE.Group();
    if (kind === 'arrow') {
      const m1 = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.8), new THREE.MeshLambertMaterial({ color: '#6b4a2a' }));
      const m2 = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.02, 0.15), new THREE.MeshLambertMaterial({ color: '#eee' })); m2.position.z = -0.35;
      g.add(m1, m2);
    } else if (kind === 'axe') {
      const w = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.5, 0.05), new THREE.MeshLambertMaterial({ color: '#7a5532' }));
      const b = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.2, 0.18), new THREE.MeshLambertMaterial({ color: '#d7dbe0', emissive: '#334455' })); b.position.set(0, 0.2, 0.08);
      this.spin = new THREE.Group(); this.spin.add(w, b); g.add(this.spin);
    } else if (kind === 'boulder') {
      const m = new THREE.Mesh(GEO.rock, new THREE.MeshLambertMaterial({ color: '#cfe6f2', emissive: '#1f4a66', flatShading: true })); m.scale.setScalar(1.6); g.add(m); this.spin = m;
    }
    g.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    this.mesh = g; G.scene.add(g); this.sync();
  }
  sync() {
    this.mesh.position.copy(this.pos);
    if (this.kind === 'arrow') this.mesh.lookAt(V.copy(this.pos).add(this.vel));
    else { this.mesh.rotation.y = Math.atan2(this.vel.x, this.vel.z); if (this.spin) this.spin.rotation.x += 0.4; }
  }
  update(dt) {
    const G = this.G, o = this.o;
    this.life -= dt;
    this.vel.y -= (o.grav || 0) * dt;
    this.pos.addScaledVector(this.vel, dt);
    const gy = heightAt(this.pos.x, this.pos.z);
    // Treffer
    if (o.owner === 'player') {
      for (const e of G.enemies) {
        if (!e.alive || e.noHit) continue;
        const cy = e.pos.y + e.h * (e.cfg.quad ? 0.4 : 0.55);
        if (Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) < e.radius + 0.35 && Math.abs(cy - this.pos.y) < e.h * 0.6 + 0.3) {
          e.damage(o.dmg, { pos: this.pos.clone().sub(this.vel.clone().setY(0).normalize()), owner: 'player' }, { knock: 2.5 }); G.stop(0.05); G.fx.shake = Math.max(G.fx.shake, 0.15); return this.kill();
        }
      }
      for (const t of G.targets) { if (t.alive && t.test(this.pos)) { t.onHit(); G.snd.wood(); return this.kill(); } }
    } else {
      const P = G.player;
      if (o.aoe) {
        if (this.pos.y <= gy + 0.5) {
          G.snd.thud(); G.fx.shake = 0.5; G.fx.burst(V.copy(this.pos).setY(gy + 0.4), '#e6f4fb', 30, 6, 0.2, 0.9, 4, 9);
          if (Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < o.aoe + P.radius) P.damage(o.dmg, o.from, { knock: 8, aoe: true, unblockable: true });
          if (o.ring) o.ring.done = true;
          return this.kill();
        }
      } else if (Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < P.radius + 0.3 && this.pos.y > P.pos.y && this.pos.y < P.pos.y + P.h + 0.2) {
        P.damage(o.dmg, { pos: this.pos.clone().sub(this.vel.clone().setY(0).normalize().multiplyScalar(2)), stun: null }, { knock: 1.5 }); return this.kill();
      }
    }
    if (this.pos.y < gy || this.life <= 0) { if (this.kind !== 'boulder') G.fx.dust(V.copy(this.pos).setY(gy + 0.1), 4); return this.kill(); }
    this.sync();
  }
  kill() { this.alive = false; this.G.scene.remove(this.mesh); this.mesh.traverse((m) => { if (m.isMesh) { m.geometry !== GEO.rock && m.geometry.dispose(); m.material.dispose(); } }); }
}

// ================= Essen (Heilung) =================
export class Food {
  constructor(G, x, z) {
    this.G = G; this.alive = true; this.t = 0;
    const g = new THREE.Group();
    const bread = new THREE.Mesh(GEO.sph, new THREE.MeshLambertMaterial({ color: '#c8873a', flatShading: true, emissive: '#3a1c00' }));
    bread.scale.set(0.5, 0.3, 0.35); g.add(bread);
    const ap = new THREE.Mesh(GEO.sph, new THREE.MeshLambertMaterial({ color: '#c62a22', flatShading: true })); ap.scale.setScalar(0.22); ap.position.set(0.25, 0.05, 0.1); g.add(ap);
    this.mesh = g; this.pos = new THREE.Vector3(x, heightAt(x, z) + 0.4, z); g.position.copy(this.pos); G.scene.add(g);
  }
  update(dt) {
    this.t += dt; this.mesh.rotation.y += dt * 2; this.mesh.position.y = this.pos.y + Math.sin(this.t * 3) * 0.1;
    const P = this.G.player;
    if (Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z) < 1 + P.radius) {
      const heal = Math.round(P.maxHp * 0.3);
      P.hp = Math.min(P.maxHp, P.hp + heal);
      this.G.fx.number(V.copy(P.pos).setY(P.pos.y + P.h), '+' + heal, 'heal'); this.G.snd.pickup();
      this.G.fx.sparkle(this.pos, '#8aff8a', 10);
      this.kill();
    }
    if (this.t > 60) this.kill();
  }
  kill() { this.alive = false; this.G.scene.remove(this.mesh); }
}
