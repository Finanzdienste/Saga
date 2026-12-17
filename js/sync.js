// Ein Spielstand für Handy, iPad und Laptop: Abgleich über Tobis Supabase.
// Zugang nur über den Geräte-Code (12 Zeichen); der Server kennt nur seine
// Prüfsumme. Ohne Netz spielt man einfach weiter, abgeglichen wird später.
// Regel: Fortschritt gewinnt; eine bewusst neu begonnene Saga (neueres gen)
// ersetzt die alte auf allen Geräten.

const API = 'https://vjyohppohmvhhxgwouti.supabase.co/rest/v1/rpc/';
const KEY = 'sb_publishable_wTUNShIKMFjCOmZzQuuN-A_vFHPkKUI';
const CODE_KEY = 'saga-code', STAND_KEY = 'saga-abgleich';
const ABC = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1 – leicht abzutippen
const AUS = /[?&]nosync/.test(location.search);

export function normCode(s) {
  const c = String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[A-HJ-NP-Z2-9]{12}$/.test(c) ? c : null;
}
export const zeigeCode = (c) => (c ? c.slice(0, 4) + '-' + c.slice(4, 8) + '-' + c.slice(8) : '');
function neuerCode() {
  const b = new Uint8Array(12); crypto.getRandomValues(b);
  return [...b].map((x) => ABC[x & 31]).join('');
}
// Fortschritt als eine Zahl: vollendet, Kapitel, Aufgabe, Ruhm, Spielzeit
export function rang(s) {
  if (!s) return -1;
  const t = Math.min(999999, Math.floor(((s.stats && s.stats.time) || 0) / 10));
  return (s.done ? 1e15 : 0) + Math.min(9, s.ch | 0) * 1e14 + Math.min(999, s.qi | 0) * 1e11 + Math.min(99999, Math.max(0, s.ruhm | 0)) * 1e6 + t;
}
// ist a weiter als b?
export function weiter(a, b) {
  if (!a) return false; if (!b) return true;
  const ga = a.gen || 0, gb = b.gen || 0;
  return ga !== gb ? ga > gb : rang(a) > rang(b);
}
const gleich = (a, b) => a && b && (a.gen || 0) === (b.gen || 0) && rang(a) === rang(b);

async function rpc(name, body) {
  const r = await fetch(API + name, { method: 'POST', headers: { apikey: KEY, 'Content-Type': 'application/json' }, body: JSON.stringify(body), keepalive: name === 'saga_speichern' && JSON.stringify(body).length < 60000 });
  if (!r.ok) throw new Error('Abgleich ' + r.status);
  return r.json();
}

// h: { lesen() -> Spielstand|null, fassung, neuerStand(wolke) } – neuerStand entscheidet,
// ob der weitere Stand vom anderen Gerät übernommen wird (im Spiel wird erst gefragt).
export class Sync {
  constructor(h) {
    this.h = h; this.status = AUS ? 'aus' : 'bereit'; this.zuletzt = +localStorage.getItem(STAND_KEY) || 0;
    this.offen = false; this.laeuft = null; this.t = null; this.onStatus = () => {};
  }
  get code() { try { return localStorage.getItem(CODE_KEY); } catch (e) { return null; } }
  set code(c) { try { if (c) localStorage.setItem(CODE_KEY, c); else localStorage.removeItem(CODE_KEY); } catch (e) {} }
  get aktiv() { return !AUS; }
  setStatus(s) { this.status = s; if (s === 'ok') { this.zuletzt = Date.now(); try { localStorage.setItem(STAND_KEY, String(this.zuletzt)); } catch (e) {} } this.onStatus(s); }
  // Code für dieses Gerät (beim ersten Speichern von selbst)
  sichereCode() { if (!this.code) this.code = neuerCode(); return this.code; }
  // Cloud-Stand holen und mit dem eigenen vergleichen
  async abgleichen() {
    if (AUS || !this.code) return null;
    if (this.laeuft) return this.laeuft;
    this.laeuft = (async () => {
      try {
        const lokal = this.h.lesen();
        const r = await rpc('saga_laden', { p_code: this.code });
        const wolke = r && r.daten ? { ...r.daten, gen: r.gen } : null;
        if (wolke && weiter(wolke, lokal)) { this.setStatus('ok'); this.melde(wolke); return 'geholt'; }
        if (lokal && !gleich(lokal, wolke)) await this.senden(lokal);
        else this.setStatus('ok');
        return 'ok';
      } catch (e) { this.setStatus('offline'); return null; } finally { this.laeuft = null; }
    })();
    return this.laeuft;
  }
  async senden(s) {
    const r = await rpc('saga_speichern', { p_code: this.code, p_daten: s, p_gen: s.gen || 0, p_rang: rang(s), p_fassung: this.h.fassung });
    this.offen = false;
    if (r && r.angenommen === false && r.daten) {
      // ein anderes Gerät ist weiter
      const wolke = { ...r.daten, gen: r.gen };
      if (weiter(wolke, this.h.lesen())) { this.setStatus('ok'); this.melde(wolke); return 'geholt'; }
    }
    this.setStatus('ok');
    return 'gesendet';
  }
  // denselben weiteren Stand nur einmal anbieten, wenn man ihn abgelehnt hat
  melde(wolke) {
    const k = (wolke.gen || 0) + ':' + rang(wolke);
    if (k === this.abgelehnt) return;
    this.h.neuerStand(wolke, () => { this.abgelehnt = k; });
  }
  // nach jedem Speichern: kurz warten, dann hochladen
  gespeichert() {
    if (AUS) return;
    this.sichereCode(); this.offen = true;
    clearTimeout(this.t); this.t = setTimeout(() => this.jetzt(), 2500);
  }
  async jetzt(immer = false) {
    clearTimeout(this.t);
    if (AUS || !this.code || (!immer && !this.offen)) return;
    const s = this.h.lesen(); if (!s) return;
    try { await this.senden(s); } catch (e) { this.setStatus('offline'); }
  }
  // anderen Code eintragen; Rückgabe: Stand in der Wolke (oder null)
  async pruefen(code) {
    const r = await rpc('saga_laden', { p_code: code });
    return r && r.daten ? { ...r.daten, gen: r.gen } : null;
  }
}
