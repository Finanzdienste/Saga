// Handy-Steuerung: linker Daumen laufen (schwebender Stick), rechter Daumen
// wischt die Kamera, Knöpfe rechts unten für Kampf, oben rechts Pause.
export function initTouch(o) {
  const body = document.body;
  let on = false;
  const enable = () => {
    if (on) return;
    on = true; body.classList.add('touch');
    o.onEnable && o.onEnable();
  };
  try { if (matchMedia('(pointer: coarse)').matches) enable(); } catch (e) {}
  addEventListener('touchstart', enable, { passive: true });

  const layer = document.getElementById('tLayer'), base = document.getElementById('tStick'), knob = document.getElementById('tKnob');
  const R = 58;
  const stick = { id: null, x0: 0, y0: 0, x: 0, y: 0 };
  const looks = new Map();

  layer.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse') { o.mouse && o.mouse(e); return; }
    e.preventDefault(); enable();
    if (o.tap()) return;
    try { layer.setPointerCapture(e.pointerId); } catch (err) {}
    if (e.clientX < innerWidth * 0.45 && stick.id === null) {
      stick.id = e.pointerId; stick.x0 = e.clientX; stick.y0 = e.clientY; stick.x = stick.y = 0;
      base.style.left = e.clientX + 'px'; base.style.top = e.clientY + 'px'; base.style.display = 'block';
      knob.style.transform = 'translate(0,0)';
    } else looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
  });
  layer.addEventListener('pointermove', (e) => {
    if (e.pointerId === stick.id) {
      let dx = e.clientX - stick.x0, dy = e.clientY - stick.y0;
      const d = Math.hypot(dx, dy);
      if (d > R) { dx *= R / d; dy *= R / d; }
      stick.x = dx / R; stick.y = dy / R;
      knob.style.transform = `translate(${dx}px,${dy}px)`;
    } else if (looks.has(e.pointerId)) {
      const p = looks.get(e.pointerId);
      o.look(e.clientX - p.x, e.clientY - p.y);
      p.x = e.clientX; p.y = e.clientY;
    }
  });
  const up = (e) => {
    if (e.pointerId === stick.id) { stick.id = null; stick.x = stick.y = 0; base.style.display = 'none'; }
    looks.delete(e.pointerId);
  };
  layer.addEventListener('pointerup', up);
  layer.addEventListener('pointercancel', up);
  layer.addEventListener('contextmenu', (e) => e.preventDefault());

  const btn = (id, code, hold) => {
    const b = document.getElementById(id);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); enable();
      if (o.tap()) return;
      o.pressed.add(code); if (hold) o.keys.add(code);
      b.classList.add('down');
      try { b.setPointerCapture(e.pointerId); } catch (err) {}
    });
    const rel = () => { if (hold) o.keys.delete(code); b.classList.remove('down'); };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel);
    b.addEventListener('contextmenu', (e) => e.preventDefault());
  };
  btn('tAtk', 'KeyJ'); btn('tHvy', 'KeyK'); btn('tRoll', 'Space'); btn('tBlk', 'KeyQ', true);
  btn('tAxe', 'KeyF'); btn('tRage', 'KeyR'); btn('tUse', 'KeyE'); btn('tLock', 'KeyT');
  document.getElementById('tPause').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); o.pause(); });

  return {
    get on() { return on; },
    move() { return stick.id === null ? null : { x: stick.x, y: stick.y, mag: Math.hypot(stick.x, stick.y) }; },
    release() { stick.id = null; stick.x = stick.y = 0; base.style.display = 'none'; looks.clear(); for (const k of ['KeyQ']) o.keys.delete(k); },
  };
}

// Tastatur-Hinweise in Handy-Sprache übersetzen
const ERSATZ = [
  [/WASD: laufen · Maus: umsehen · Shift: rennen · E: reden/g, 'Linke Seite: laufen (weit ziehen = rennen) · rechte Seite wischen: umsehen · bei Personen erscheint ein Reden-Knopf'],
  [/Linksklick oder J: schlagen \(mehrmals = Kombo\) · Rechtsklick oder K: schwerer Schlag/g, 'Schlag: schlagen (mehrmals = Kombo) · Schwer: schwerer Schlag'],
  [/Leertaste: Rolle \(weicht Schlägen aus\) · Q oder L halten: blocken/g, 'Rolle: weicht Schlägen aus · Block halten: blocken'],
  [/Mit Shift rennst du, mit der Leertaste machst du einen Satz nach vorn/g, 'Wenn du den Stick weit ziehst, rennst du, mit Rolle machst du einen Satz nach vorn'],
  [/F: Wurfaxt – fliegt dorthin, wohin die Kamera schaut/g, 'Axt: Wurfaxt – fliegt dorthin, wohin die Kamera schaut'],
  [/Q halten: Schild · genau beim Treffer blocken = Parade · R: Berserkerwut \(wenn die Leiste voll ist\)/g, 'Block halten: Schild · genau beim Treffer blocken = Parade · Wut: Berserkerwut (wenn die Leiste voll ist)'],
  [/\(Rechtsklick\/K\)/g, '(Schwer-Knopf)'],
  [/Rechtsklick oder K für einen schweren Schlag/g, 'Der Schwer-Knopf gibt einen schweren Schlag'],
  [/mit der Wurfaxt \(F\)/g, 'mit der Wurfaxt (Axt-Knopf)'],
  [/drück R/g, 'tippe auf Wut'],
  [/Drück E, wenn/g, 'Tippe, wenn'],
];
export function touchText(s) { for (const [a, b] of ERSATZ) s = s.replace(a, b); return s; }
