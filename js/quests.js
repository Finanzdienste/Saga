// Die Saga: Kapitel, Aufgaben, Dialoge
import { PL, heightAt } from './world.js';
import { buildTarget, buildBoulder, buildCage, buildRuneStone, buildGate, buildLogPile, buildShip, buildTable } from './models.js';
import { fmtM } from './util.js';

export const CHAPTERS = {
  1: { title: 'Kindheit', sub: 'Das Holzschwert', goal: 110, music: 'calm' },
  2: { title: 'Jugend', sub: 'Wölfe, Keiler und ein Bär', goal: 165, music: 'calm' },
  3: { title: 'Die junge Kriegerin', sub: 'Räuber aus dem Osten', goal: 215, music: 'calm' },
  4: { title: 'Die Schildmaid', sub: 'Raubzug nach Svartøy', goal: 245, music: 'calm' },
  5: { title: 'Die Legende', sub: 'Der Frostriese', goal: 420, music: 'winter' },
};
export const SKIP_TEXT = { 2: 'Sechs Jahre später …', 3: 'Vier Jahre später …', 4: 'Vier Jahre später …', 5: 'Fünf Jahre später …' };

// ---------- NPC-Aussehen ----------
const LOOK = {
  ragnhild: { female: true, skin: '#eac0a0', hair: '#d9b45a', hairStyle: 'braids', tunic: '#8a5a7a', apron: '#d9cdb4', pants: '#5a4a3a' },
  torvald: { skin: '#e0b090', hair: '#b8b4ad', beard: true, longBeard: true, hairStyle: 'long', tunic: '#5a4a3a', armor: 'leather', eyepatch: true, cloak: '#4a3a2c', fur: '#7a6a5a', weapon: 'axe' },
  brokk: { skin: '#d6a07a', hair: '#3a2a1c', beard: true, beardColor: '#5a3a24', hairStyle: 'bald', tunic: '#6b5a45', apron: '#4a3020', width: 1.35, bracers: '#3a2a1c' },
  gunnhild: { female: true, skin: '#efc6a6', hair: '#c9c4bb', hairStyle: 'bun', tunic: '#6b7a4a', apron: '#e2d6c2' },
  ulf: { skin: '#e0b090', hair: '#b5532a', beard: true, hairStyle: 'short', tunic: '#7a3a2a', width: 1.5, fur: '#6b4a2a' },
  hilde: { female: true, skin: '#eac0a0', hair: '#6b4428', hairStyle: 'braids', tunic: '#7a8a5a', hood: '#5a6a3a' },
  arnulf: { skin: '#d9a582', hair: '#6b4428', beard: true, hairStyle: 'short', tunic: '#4a5a3a', cloak: '#3a4a2c', bow: true },
  eirik: { skin: '#e0b090', hair: '#c9a046', beard: true, longBeard: true, hairStyle: 'long', tunic: '#8a1f1f', cloak: '#8a1f1f', fur: '#e2d6c2', helmet: 'crown', armor: 'mail', weapon: 'sword', width: 1.2 },
  groa: { female: true, skin: '#e8c6aa', hair: '#e8e3da', hairStyle: 'long', tunic: '#2a3a5a', cloak: '#1f2a44', hood: '#1f2a44', weapon: 'staff' },
  bjorn1: { skin: '#e8b996', hair: '#8a5a2a', hairStyle: 'short', tunic: '#a07a3a', pants: '#5a4a38', headRatio: 0.19, weapon: 'woodsword', width: 0.95 },
  bjorn2: { skin: '#e8b996', hair: '#8a5a2a', hairStyle: 'short', tunic: '#a07a3a', pants: '#5a4a38', headRatio: 0.16, weapon: 'axe' },
  bjorn3: { skin: '#e8b996', hair: '#8a5a2a', hairStyle: 'short', beard: true, tunic: '#7a5a2a', armor: 'leather', pants: '#4a3a2c', weapon: 'sword', shield: '#3d6b3a' },
  v1: { female: true, skin: '#eac0a0', hair: '#26201c', hairStyle: 'braids', tunic: '#5a6a8a', apron: '#cfc3a8' },
  v2: { skin: '#d6a07a', hair: '#8a6a3a', beard: true, hairStyle: 'short', tunic: '#6e4c36' },
  v3: { female: true, skin: '#efc6a6', hair: '#b5532a', hairStyle: 'long', tunic: '#8a6a3a' },
  v4: { skin: '#e8c0a0', hair: '#d9b45a', beard: true, hairStyle: 'short', tunic: '#4a5a6a', fur: '#6b5a45' },
  prisoner: { skin: '#e0b090', hair: '#6b4428', hairStyle: 'short', beard: true, tunic: '#7a6a55' },
};

export const NAMES = { ragnhild: 'Mutter Ragnhild', torvald: 'Torvald Einauge', brokk: 'Brokk der Schmied', gunnhild: 'Gunnhild', ulf: 'Ulf der Starke', hilde: 'Hilde die Hirtin', arnulf: 'Arnulf der Jäger', eirik: 'Jarl Eirik', groa: 'Groa die Seherin', bjorn: 'Bjørn', v1: 'Sigrun', v2: 'Halvar', v3: 'Ingrid', v4: 'Knut', prisoner: 'Gefangener' };

export function setupNPCs(G, ch) {
  for (const id of Object.keys(G.npcs)) G.removeNPC(id);
  const h = G.player ? G.player.h : 1.1;
  const add = (id, look, x, z, yaw, chatter, o = {}) => G.addNPC(id, NAMES[id], look, x, z, yaw, { chatter, ...o });
  add('ragnhild', LOOK.ragnhild, -23, 31, 2.6, [
    () => `Du bist schon ${fmtM(G.player.h)} groß! Wo soll das nur hinführen?`,
    'Iss genug, mein Schatz. Kriegerinnen brauchen Kraft.',
    'Dein Vater wäre so stolz auf dich.',
  ], { h: 1.72 });
  add('torvald', LOOK.torvald, ch <= 2 ? -36 : -7, ch <= 2 ? -4 : -21, ch <= 2 ? -1.2 : 0.4, [
    'Ein Schlag, ein Schritt, ein Atemzug. So kämpft man.',
    'Rechtsklick oder K für einen schweren Schlag. Der bricht jede Deckung.',
    'Wenn du im richtigen Moment blockst, gerät dein Gegner ins Taumeln.',
    () => `Ich habe es immer gesagt: Eines Tages bist du größer als ich.`,
  ], { h: 1.86 });
  add('brokk', LOOK.brokk, 23, 6.2, 3.1, ['*klong* *klong* … Oh, du bist es!', 'Eine gute Waffe ist wie ein guter Freund. Pflege sie.', 'Die Esse ist heiß, komm ihr nicht zu nah.'], { h: 1.83 });
  add('gunnhild', LOOK.gunnhild, 13, 28.5, 3.3, ['Meine Hühner legen die besten Eier im ganzen Fjord.', 'Henrietta hat seit dem Fuchs nie wieder ein Ei verlegt.'], { h: 1.62 });
  add('ulf', LOOK.ulf, 40, 18, 2.2, [() => G.player.h > 1.85 ? 'Du bist ja breiter als ich! Das hat noch keiner geschafft.' : 'Stärke kommt von Herzen und von viel Haferbrei.', 'Steinheben ist der edelste Sport der Welt.'], { h: 1.95 });
  add('hilde', LOOK.hilde, -70, -26, -1.6, ['Meine Schafe danken dir.', 'Hörst du die Wölfe? Nein? Gut so.'], { h: 1.68 });
  add('eirik', LOOK.eirik, 4, -24, 0, ['Unser Dorf ist klein, aber unsere Herzen sind groß.', () => ch >= 4 ? 'Meine beste Schildmaid!' : 'Trainiere fleißig, junge Kriegerin.'], { h: 1.9 });
  add('v1', LOOK.v1, 2.5, 9, 3.6, ['Schönes Wetter heute.', () => `Bei Odin, bist du gewachsen!`, 'Das Wasser im Brunnen ist eiskalt.'], { h: 1.66 });
  add('v2', LOOK.v2, -5, -18.5, 3.14, ['Met! Wo ist der Met?', 'Ich habe einmal einen Troll gesehen. Glaube ich.'], { h: 1.8 });
  add('v3', LOOK.v3, 17, 21, -0.5, ['Hast du die Runensteine gesehen? Überall im Land soll es welche geben.', 'Man sagt, versteckte Runensteine bringen Ruhm.'], { h: 1.7 });
  add('v4', LOOK.v4, -10, 40, 2.5, ['Mein Boot hat ein Loch. Schon wieder.', 'Die Fische beißen heute nicht.'], { h: 1.78 });
  if (ch >= 2) add('arnulf', LOOK.arnulf, -10, -73, 0.2, ['Der Wald ist voller Spuren. Wölfe, Keiler … und Schlimmeres.', 'Schleich dich nie von vorn an einen Bären heran.'], { h: 1.8 });
  if (ch >= 2) add('bjorn', ch === 2 ? LOOK.bjorn2 : LOOK.bjorn3, ch === 2 ? -40 : 8, ch === 2 ? 5 : -22, ch === 2 ? 1 : -0.4, ch === 2 ? ['Ich trainiere jeden Tag! Irgendwann schlage ich dich.', 'Na gut … vielleicht auch nicht.'] : ['Früher war ich größer als du. Weißt du noch?', 'Ich bin froh, dass du auf unserer Seite kämpfst.'], { h: ch === 2 ? 1.55 : 1.82 });
  if (ch === 5) add('groa', LOOK.groa, -4, -21, 0.2, ['Die Runen flüstern deinen Namen.', 'Der Riese fürchtet das Licht der Runen.'], { h: 1.7 });
}

// ---------- Hilfen ----------
function waves(G, q, list, tag) {
  q.wave = 0; q.total = list.reduce((a, w) => a + w.length, 0); q.count = 0;
  const spawnWave = () => { for (const [type, x, z, o] of list[q.wave]) G.spawn(type, x, z, { tag, alert: true, leash: 120, ...(o || {}) }); };
  spawnWave();
  q.onKill = (e) => {
    if (e.tag !== tag) return;
    q.count++; G.objective(q.objText, q.count, q.total);
    if (G.aliveTag(tag) === 0) {
      q.wave++;
      if (q.wave < list.length) { G.toast('Weitere Gegner kommen!'); G.after(1.5, spawnWave); }
      else if (q.onWavesDone) q.onWavesDone();
      else q.finish();
    }
  };
}
const ring = (cx, cz, r, n, off = 0) => Array.from({ length: n }, (_, i) => [cx + Math.cos(off + (i / n) * Math.PI * 2) * r, cz + Math.sin(off + (i / n) * Math.PI * 2) * r]);

// ---------- Aufgaben ----------
export const QUESTS = {
  1: [
    {
      id: 'morgen', title: 'Ein neuer Morgen', ruhm: 5, cp: PL.spawn,
      start(G, q) {
        G.say([['ragnhild', '{name}! Endlich bist du wach. Der alte Torvald wartet auf dem Übungsplatz auf dich.'], ['hero', 'Bekomme ich heute ein echtes Schwert?'], ['ragnhild', 'Ein Holzschwert. Du bist sechs. Und jetzt lauf!']], () => {
          G.hint('WASD: laufen · Maus: umsehen · Shift: rennen · E: reden');
        });
        G.objective('Sprich mit Torvald auf dem Übungsplatz'); G.markNPC('torvald');
      },
      talk(G, q, id) {
        if (id !== 'torvald') return false;
        G.say([['torvald', 'Da ist ja meine kleine Kriegerin! Klein bist du, das stimmt. Aber in dir brennt ein Feuer.'], ['torvald', 'Nimm dieses Holzschwert. Zeig den Übungspuppen, wer hier die Stärkste ist!']], () => q.finish());
        return true;
      },
    },
    {
      id: 'puppen', title: 'Das Holzschwert', ruhm: 15, cp: [-36, 2],
      start(G, q) {
        q.count = 0;
        for (const [x, z] of [[-47, -3], [-43, 5], [-39, -4]]) G.spawn('dummy', x, z, { tag: 'puppe', yaw: Math.PI / 2 });
        G.objective('Zerschlage die Übungspuppen', 0, 3); G.markTag('puppe');
        G.hint('Linksklick oder J: schlagen (mehrmals = Kombo) · Rechtsklick oder K: schwerer Schlag');
      },
      onKill(G, q, e) { if (e.tag !== 'puppe') return; q.count++; G.objective('Zerschlage die Übungspuppen', q.count, 3); if (q.count >= 3) G.after(0.8, () => G.say([['torvald', 'Ha! Die Puppen zittern vor dir. Aber Puppen schlagen nicht zurück …'], ['torvald', 'Bjørn! Komm her, du Großmaul. Zeit für einen Übungskampf.']], () => { G.clearTag('puppe'); q.finish(); })); },
    },
    {
      id: 'bjorn', title: 'Übungskampf gegen Bjørn', ruhm: 20, cp: [-36, 2],
      start(G, q) {
        q.e = G.spawn('kid', -44, 2, { tag: 'bjorn', yaw: Math.PI / 2 });
        q.e.alert = false; q.e.cfg = { ...q.e.cfg, aggro: 0 };
        G.say([['bjorn', 'Du willst gegen mich kämpfen? Ich bin acht. Und viel größer als du!'], ['hero', 'Das werden wir ja sehen.'], ['torvald', 'Leertaste zum Ausweichen, Q zum Blocken. Und keine Tränen, ihr zwei!']], () => {
          q.e.alert = true; q.e.cfg.aggro = 40;
          G.hint('Leertaste: Rolle (weicht Schlägen aus) · Q oder L halten: blocken');
        });
        G.objective('Besiege Bjørn im Übungskampf'); G.markTag('bjorn');
      },
      onKill(G, q, e) {
        if (e.tag !== 'bjorn') return;
        G.say([['bjorn', 'Au! Okay, okay! Du hast gewonnen …'], ['torvald', 'Hohoho! Geschlagen von einem Mädchen, das ihm kaum bis zur Nase reicht!'], ['bjorn', 'Das war Glück. Nächstes Mal …']], () => { G.clearTag('bjorn'); q.finish(); });
      },
    },
    {
      id: 'huehner', title: 'Hühnerjagd', ruhm: 20, cp: [10, 24],
      start(G, q) {
        q.stage = 0;
        G.objective('Sprich mit Gunnhild beim Hühnerstall'); G.markNPC('gunnhild');
      },
      talk(G, q, id) {
        if (id !== 'gunnhild' || q.stage) return false;
        q.stage = 1; q.count = 0;
        G.say([['gunnhild', 'Oh nein, oh nein! Meine Hühner sind ausgebüxt! Sechs Stück, überall im Dorf!'], ['gunnhild', 'Kannst du sie einfangen? Lauf einfach in sie hinein, dann hast du sie.']], () => {
          for (const [x, z] of [[-14, 14], [28, 12], [-6, -10], [20, -12], [-18, 40], [34, 38]]) G.spawn('chicken', x, z, { tag: 'huhn' });
          G.objective('Fange die Hühner', 0, 6); G.markTag('huhn');
          G.hint('Tipp: Hühner werden schnell müde. Bleib dran, dann bleiben sie japsend stehen. Mit Shift rennst du.');
        });
        return true;
      },
      update(G, q) {
        if (q.stage !== 1) return;
        const P = G.player;
        for (const e of G.enemies) {
          if (e.tag !== 'huhn' || e.caught) continue;
          // großzügig: wer das Huhn fast berührt, hat es
          if (Math.hypot(e.pos.x - P.pos.x, e.pos.z - P.pos.z) < e.radius + P.radius + 0.9) {
            e.caught = true; e.tag = 'huhn-ok'; G.snd.cluck(); G.snd.pickup(); G.fx.burst(e.pos.clone().setY(e.pos.y + 0.3), '#ffffff', 14, 2.5, 0.07, 0.7, 2, 4);
            q.count++; G.objective('Fange die Hühner', q.count, 6);
            G.toast(`Huhn gefangen! ${q.count} von 6`, 'big');
            // Amy hält das Huhn hoch, dann flattert es zurück in den Stall
            if (!P.act) P.startAct('lift', 0.9);
            e.carry = 0.9;
            e.onCarried = (h) => {
              const x = PL.pen[0] - 3 + Math.random() * 5, z = PL.pen[1] - 2 + Math.random() * 3;
              G.fx.sparkle(h.pos.clone(), '#fff2c0', 10);
              h.pos.set(x, heightAt(x, z), z); h.home.copy(h.pos); h.sync();
              G.fx.sparkle(h.pos.clone().setY(h.pos.y + 0.4), '#fff2c0', 10);
            };
            if (q.count >= 6) { q.stage = 2; G.say([['gunnhild', 'Alle wieder da! Du bist flinker als ein Wiesel, {name}!']], () => q.finish()); }
          }
        }
      },
    },
    {
      id: 'steine', title: 'Kraftprobe', ruhm: 25, cp: [40, 10],
      start(G, q) {
        q.stage = 0; q.lifted = 0;
        G.objective('Sprich mit Ulf beim Steinplatz'); G.markNPC('ulf');
      },
      talk(G, q, id) {
        if (id !== 'ulf' || q.stage) return false;
        q.stage = 1;
        G.say([['ulf', 'Ho! Willst du Steinheben? Nur die Stärksten heben den großen Stein.'], ['ulf', 'Fang mit dem Kiesel an, Kleine. Drück E, wenn der Zeiger im grünen Feld ist.']], () => {
          const sizes = [0.45, 0.7, 1.0], names = ['Kieselstein', 'Feldstein', 'Riesenstein'];
          q.stones = sizes.map((s, i) => {
            const x = PL.stones[0] - 3 + i * 3, z = PL.stones[1] + 1;
            const b = buildBoulder(s); b.g.position.set(x, heightAt(x, z), z); G.addProp('stone' + i, b.g);
            G.addInteract({ id: 'stone' + i, x, z, r: 1.6 + s, label: names[i] + ' heben', use: () => {
              G.minigame({ zone: 0.32 - i * 0.06, speed: 0.9 + i * 0.3, title: names[i] }, (ok) => {
                if (!ok) { G.toast('Zu früh oder zu spät! Versuch es nochmal.'); return; }
                G.removeInteract('stone' + i);
                G.player.startAct('lift', 1.4); G.player.yaw = Math.atan2(x - G.player.pos.x, z - G.player.pos.z);
                const g = b.g; G.after(0.8, () => { g.position.y += s * 1.8; }); G.after(1.6, () => { g.position.y = heightAt(x, z); G.fx.dust(g.position.clone(), 12); G.snd.thud(); });
                G.addRuhm(0, names[i] + ' gehoben!');
                q.lifted++; G.objective('Hebe die drei Steine', q.lifted, 3);
                if (q.lifted >= 3) G.after(1.8, () => G.say([['ulf', 'Bei Thors Bart! Ein sechsjähriges Mädchen hebt den Riesenstein!'], ['ulf', 'Aus dir wird mal eine ganz Große, {name}. Merk dir meine Worte.']], () => q.finish()));
              });
            } });
            return b;
          });
          G.objective('Hebe die drei Steine', 0, 3); G.setMarker(PL.stones[0], PL.stones[1]);
        });
        return true;
      },
      cleanup(G, q) { [0, 1, 2].forEach((i) => G.removeInteract('stone' + i)); },
    },
    {
      id: 'fuchs', title: 'Der freche Fuchs', ruhm: 30, cp: [10, 24],
      start(G, q) {
        G.say([['gunnhild', 'Hiiilfe! Der Fuchs hat Henrietta geschnappt! Er läuft zum Waldrand im Norden!']]);
        q.e = G.spawn('fox', PL.forestEdge[0], PL.forestEdge[1], { tag: 'fuchs', aggro: 14, leash: 30 });
        q.hen = G.spawn('chicken', PL.forestEdge[0] + 2, PL.forestEdge[1] + 1, { tag: 'henrietta' });
        G.objective('Verjage den Fuchs am Waldrand'); G.markTag('fuchs');
      },
      onKill(G, q, e) {
        if (e.tag !== 'fuchs') return;
        G.say([['hero', 'Und lass dich hier nie wieder blicken!'], ['narr', 'Der Fuchs flitzt winselnd in den Wald davon. Henrietta ist gerettet.']], () => {
          G.clearTag('henrietta');
          G.say([['gunnhild', 'Henrietta! Mein Liebling! Danke, danke, danke, {name}!'], ['torvald', 'Ein Fuchs heute, ein Wolf morgen. Du wirst einmal eine große Kriegerin, {name}.'], ['torvald', 'Eine sehr große.']], () => q.finish());
        });
      },
    },
  ],
  2: [
    {
      id: 'axt', title: 'Vaters Handaxt', ruhm: 5, cp: PL.spawn,
      start(G, q) { G.objective('Hol dir deine Axt bei Brokk dem Schmied'); G.markNPC('brokk'); },
      talk(G, q, id) {
        if (id !== 'brokk') return false;
        G.say([['brokk', 'Da bist du ja! Bist ganz schön gewachsen, {name}.'], ['brokk', 'Dein Vater hat mir aufgetragen, dir das hier zu geben, wenn du alt genug bist: seine Handaxt.'], ['brokk', 'Torvald meint, du sollst lernen, sie auch zu werfen. Geh zum Übungsplatz.']], () => {
          G.hint('F: Wurfaxt – fliegt dorthin, wohin die Kamera schaut'); q.finish();
        });
        return true;
      },
    },
    {
      id: 'werfen', title: 'Axtwerfen', ruhm: 20, cp: [-36, 2],
      start(G, q) {
        q.count = 0;
        const spots = [[-50, -5], [-50, 1], [-50, 7], [-60, -2], [-64, 5]];
        spots.forEach(([x, z], i) => {
          const t = buildTarget(); t.g.position.set(x, heightAt(x, z), z); t.g.rotation.y = Math.PI / 2; G.addProp('target' + i, t.g);
          G.addTarget({ id: 'target' + i, pos: t.g.position, aimPoint: () => t.g.position.clone().setY(t.g.position.y + 1.4),
            test: (p) => Math.hypot(p.x - x, p.z - z) < 0.9 && Math.abs(p.y - (t.g.position.y + 1.4)) < 0.9,
            onHit: () => { t.face.rotation.x = -1.2; t.face.position.y = 1.1; G.removeTarget('target' + i); q.count++; G.objective('Triff die Zielscheiben mit der Wurfaxt (F)', q.count, 5); G.fx.sparkle(t.g.position.clone().setY(t.g.position.y + 1.4)); if (q.count >= 5) G.after(0.6, () => G.say([['torvald', 'Fünf von fünf! Die Wölfe sollten sich in Acht nehmen.'], ['torvald', 'Apropos Wölfe: Hilde die Hirtin hat Ärger auf der Weide im Westen.']], () => q.finish())); } });
        });
        G.objective('Triff die Zielscheiben mit der Wurfaxt (F)', 0, 5); G.setMarker(-55, 2);
      },
    },
    {
      id: 'woelfe', title: 'Wölfe an der Weide', ruhm: 30, cp: [-60, -24],
      start(G, q) {
        q.stage = 0;
        for (let i = 0; i < 7; i++) { const a = i * 0.9; G.spawn('sheep', PL.pasture[0] + Math.cos(a) * 8, PL.pasture[1] + Math.sin(a) * 6, { tag: 'schaf' }); }
        G.objective('Sprich mit Hilde an der Weide'); G.markNPC('hilde');
      },
      talk(G, q, id) {
        if (id !== 'hilde' || q.stage) return false;
        q.stage = 1;
        G.say([['hilde', 'Wölfe! Jede Nacht holen sie ein Schaf, und jetzt kommen sie sogar am Tag!'], ['hilde', 'Da! Sie kommen aus dem Wald!']], () => {
          q.objText = 'Vertreibe die Wölfe'; G.objective(q.objText, 0, 7);
          q.onWavesDone = () => G.say([['hilde', 'Sie sind weg! Meine Schafe sind gerettet. Du bist eine echte Heldin, {name}!']], () => q.finish());
          waves(G, q, [
            [['wolf', -95, -62], ['wolf', -88, -66], ['wolf', -102, -58]],
            [['wolf', -80, -70], ['wolf', -98, -68], ['wolf', -90, -74, { hpMul: 1.8, cfg: { scale: 1.3, name: 'Leitwolf', dmg: 12 } }], ['wolf', -105, -64]],
          ], 'wolf-q');
          G.markTag('wolf-q');
        });
        return true;
      },
      onKill(G, q, e) { if (q.onKill) q.onKill(e); },
      cleanup(G) { G.clearTag('schaf'); },
    },
    {
      id: 'keiler', title: 'Grimborst', ruhm: 45, cp: PL.forestEdge,
      start(G, q) { q.stage = 0; G.objective('Sprich mit Arnulf dem Jäger am Waldrand'); G.markNPC('arnulf'); },
      talk(G, q, id) {
        if (id !== 'arnulf' || q.stage) return false;
        q.stage = 1;
        G.say([['arnulf', 'Du bist die, die die Wölfe vertrieben hat? Dann hör zu.'], ['arnulf', 'Ein riesiger Keiler wütet im Wald. Grimborst nennen wir ihn. Er hat schon drei Felder verwüstet.'], ['arnulf', 'Wenn er auf dich zurast: weich im letzten Moment aus. Dann kracht er gegen einen Baum.']], () => {
          q.e = G.spawn('boar', PL.boar[0], PL.boar[1], { tag: 'boss', aggro: 22 });
          G.objective('Besiege Grimborst im Wald'); G.markTag('boss');
        });
        return true;
      },
      update(G, q) { if (q.e && q.e.alive && q.e.alert && !q.bossShown) { q.bossShown = true; G.boss(q.e); G.music('battle'); } },
      onKill(G, q, e) { if (e.tag !== 'boss') return; G.boss(null); G.music('calm'); G.after(1.5, () => G.say([['hero', 'Der Keiler ist erledigt! Arnulf wird staunen.']], () => q.finish())); },
    },
    {
      id: 'baer', title: 'Die Bärenhöhle', ruhm: 60, cp: PL.forestEdge,
      start(G, q) {
        q.stage = 0; G.objective('Kehre zu Arnulf zurück'); G.markNPC('arnulf');
      },
      talk(G, q, id) {
        if (id !== 'arnulf' || q.stage) return false;
        q.stage = 1;
        G.say([['arnulf', 'Grimborst? Du?! Mit zwölf Jahren? Bei allen Göttern …'], ['arnulf', 'Dann habe ich noch etwas für dich. Tief im Wald, bei den Felsen im Nordosten, lebt ein Bär. Er hat zwei Jäger verletzt.'], ['arnulf', 'Wenn er sich aufrichtet, spring weg. Seine Pranken treffen alles um ihn herum.']], () => {
          q.e = G.spawn('bear', PL.bear[0], PL.bear[1], { tag: 'boss', aggro: 20 });
          G.objective('Besiege den Bären bei den Felsen'); G.markTag('boss');
        });
        return true;
      },
      update(G, q) { if (q.e && q.e.alive && q.e.alert && !q.bossShown) { q.bossShown = true; G.boss(q.e); G.music('battle'); G.snd.roar(); } },
      onKill(G, q, e) {
        if (e.tag !== 'boss') return; G.boss(null); G.music('calm');
        G.after(1.5, () => G.say([['narr', '{name} kehrt mit dem Fell des Bären ins Dorf zurück. Von diesem Tag an nennen die Kinder sie »Bärentöterin«.'], ['torvald', 'Zwölf Jahre alt und schon eine Legende. Was soll da noch kommen?']], () => q.finish()));
      },
    },
  ],
  3: [
    {
      id: 'geschenk', title: 'Ein Geschenk des Jarls', ruhm: 5, cp: PL.spawn,
      start(G, q) { G.objective('Sprich mit Jarl Eirik vor der Halle'); G.markNPC('eirik'); },
      talk(G, q, id) {
        if (id !== 'eirik') return false;
        G.say([['eirik', '{name}. Sechzehn Jahre alt, und schon größer als die meisten meiner Krieger.'], ['eirik', 'Nimm dieses Schwert und diesen Schild. Sie gehörten einst meiner Mutter, einer Schildmaid.'], ['torvald', 'Und ich bringe dir das Wichtigste bei: die Berserkerwut. Wenn deine Wut voll ist, drück R.']], () => {
          G.hint('Q halten: Schild · genau beim Treffer blocken = Parade · R: Berserkerwut (wenn die Leiste voll ist)');
          q.finish();
        });
        return true;
      },
    },
    {
      id: 'ueberfall', title: 'Überfall!', ruhm: 40, cp: [30, 0],
      start(G, q) {
        G.snd.horn();
        G.say([['narr', 'Ein Horn erschallt vom Osttor!'], ['bjorn', 'Räuber! Sie greifen das Dorf an! {name}, zum Osttor!']], () => {
          q.objText = 'Verteidige das Dorf';
          waves(G, q, [
            [['bandit', 68, -10], ['bandit', 70, 2], ['bandit', 74, -4], ['bandit', 72, 8]],
            [['bandit', 80, -8], ['bandit', 82, 4], ['bandit', 78, 10], ['archer', 92, -2], ['archer', 94, 8]],
          ], 'raub');
          G.objective(q.objText, 0, 9); G.markTag('raub'); G.music('battle');
        });
      },
      onKill(G, q, e) { if (q.onKill) q.onKill(e); },
      finishHook(G) { G.music('calm'); },
    },
    {
      id: 'spur', title: 'Die Spur der Räuber', ruhm: 10, cp: [40, -4],
      start(G, q) {
        G.say([['torvald', 'Sie kamen aus dem Osten. Ihr Lager kann nicht weit sein. Folge der Straße!']]);
        G.spawn('bandit', 112, -6, { tag: 'spaeher' }); G.spawn('bandit', 116, -12, { tag: 'spaeher' });
        G.objective('Folge der Spur nach Osten'); G.setMarker(PL.campGate[0], PL.campGate[1]);
      },
      update(G, q) { const P = G.player.pos; if (Math.hypot(P.x - PL.campGate[0], P.z - PL.campGate[1]) < 10) { G.toast('Das Räuberlager!'); q.finish(); } },
    },
    {
      id: 'lager', title: 'Das Räuberlager', ruhm: 50, cp: PL.campGate,
      start(G, q) {
        const [cx, cz] = PL.camp;
        q.count = 0; q.freed = 0;
        const list = [['bandit', cx - 10, cz - 6], ['bandit', cx - 8, cz + 8], ['bandit', cx + 4, cz - 4], ['bandit', cx + 6, cz + 9], ['bandit', cx + 10, cz + 1], ['archer', cx + 14, cz - 12], ['archer', cx + 16, cz + 12], ['archer', cx + 2, cz + 16]];
        for (const [t, x, z] of list) G.spawn(t, x, z, { tag: 'lager', aggro: 16, leash: 60 });
        q.cages = [[cx - 4, cz - 17], [cx + 1, cz - 18], [cx + 6, cz - 17]].map(([x, z], i) => {
          const c = buildCage(); c.g.position.set(x, heightAt(x, z), z); G.addProp('cage' + i, c.g);
          G.world.col.box(x, z, 1, 1, 0, 'quest');
          const n = G.addNPC('gef' + i, 'Gefangener', { ...LOOK.prisoner, hair: ['#6b4428', '#d9b45a', '#26201c'][i], beard: i !== 1, female: i === 1, hairStyle: i === 1 ? 'braids' : 'short' }, x, z, 0, { chatter: ['Danke!'] });
          G.addInteract({ id: 'cage' + i, x, z, r: 2.4, label: 'Käfig öffnen', use: () => {
            G.removeInteract('cage' + i); c.door.rotation.y = -1.6; G.snd.wood(); q.freed++;
            n.moveTo(x - 2.2, z + 1.5); n.play('cheer', 1.2, true);
            G.fx.sparkle(n.pos.clone().setY(n.pos.y + 1.5));
            check();
          } });
          return c;
        });
        const txt = () => `Besiege die Räuber (${q.count}/8) · Befreie die Gefangenen (${q.freed}/3)`;
        const check = () => { G.objective(txt()); if (q.count >= 8 && q.freed >= 3) q.finish(); };
        q.check = check;
        G.objective(txt()); G.setMarker(cx, cz);
      },
      onKill(G, q, e) { if (e.tag !== 'lager') return; q.count++; q.check(); },
      update(G, q) { if (G.aliveTag('lager') > 0) G.markTag('lager'); else G.setMarker(PL.camp[0] + 1, PL.camp[1] - 17); },
    },
    {
      id: 'ulfgar', title: 'Ulfgar Blutbart', ruhm: 100, cp: PL.campGate,
      start(G, q) {
        const [cx, cz] = PL.camp;
        q.e = G.spawn('ulfgar', cx + 12, cz - 7, { tag: 'boss', yaw: -1.6 });
        q.e.alert = false; q.e.aggro = 0;
        G.say([['narr', 'Aus dem großen Zelt tritt ein riesiger Mann mit rotem Bart.'], ['ulfgar', 'Wer wagt es, mein Lager zu stören? Ein Mädchen?! HA!'], ['hero', 'Ein Mädchen, das gerade deine ganze Bande besiegt hat.'], ['ulfgar', 'Dann wirst du jetzt Ulfgar Blutbart kennenlernen!']], () => {
          q.e.alert = true; q.e.aggro = 40; G.boss(q.e); G.music('battle');
        });
        G.objective('Besiege Ulfgar Blutbart'); G.markTag('boss');
      },
      update(G, q) {
        const e = q.e;
        if (e && e.alive && !q.summoned && e.hp < e.maxHp * 0.5) { q.summoned = true; G.say([['ulfgar', 'Jungs! Helft mir!']]); G.spawn('bandit', PL.camp[0] + 18, PL.camp[1] + 2, { tag: 'hilfe', alert: true }); G.spawn('bandit', PL.camp[0] + 15, PL.camp[1] - 14, { tag: 'hilfe', alert: true }); }
      },
      onKill(G, q, e) {
        if (e.tag !== 'boss') return; G.boss(null); G.music('calm'); G.clearTag('hilfe');
        G.after(1.5, () => G.say([['narr', 'Ulfgar Blutbart liegt besiegt im Staub. Die Gefangenen jubeln.'], ['narr', 'Als {name} ins Dorf zurückkehrt, wartet das ganze Dorf am Tor. Man singt Lieder über die junge Kriegerin.']], () => q.finish()));
      },
    },
  ],
  4: [
    {
      id: 'schildmaid', title: 'Die Schildmaid', ruhm: 5, cp: PL.spawn,
      start(G, q) { G.objective('Geh zur großen Halle'); G.markNPC('eirik'); },
      talk(G, q, id) {
        if (id !== 'eirik') return false;
        for (const n of ['v1', 'v2', 'v3', 'v4', 'ragnhild', 'bjorn']) G.npcs[n] && G.npcs[n].play('cheer', 1.4, false);
        G.say([['eirik', 'Hört her, alle! {name}, von heute an bist du Schildmaid unseres Dorfes!'], ['narr', 'Das ganze Dorf jubelt.'], ['eirik', 'Und ich habe gleich eine Aufgabe für dich. Jarl Hrafn von Svartøy überfällt seit Monaten unsere Handelsschiffe.'], ['eirik', 'Nimm das Langschiff am Steg und zeig ihm, was eine Schildmaid ist.'], ['brokk', 'Und nimm diese Bartaxt mit. Meine beste Arbeit!']], () => q.finish());
        return true;
      },
    },
    {
      id: 'schiff', title: 'Zum Langschiff', ruhm: 5, cp: [3, 88],
      start(G, q) {
        G.objective('Geh zum Langschiff am Steg'); G.setMarker(PL.dock[0], PL.dock[1]);
        G.addInteract({ id: 'ship', x: PL.dock[0], z: PL.dock[1], r: 3.5, label: 'Nach Svartøy segeln', use: () => {
          G.removeInteract('ship');
          G.fade(() => { G.toIsland(true); }, 'Die Überfahrt nach Svartøy …', () => q.finish());
        } });
      },
      cleanup(G) { G.removeInteract('ship'); },
    },
    {
      id: 'strand', title: 'Strandlandung', ruhm: 50, cp: PL.beach, island: true,
      start(G, q) {
        q.objText = 'Besiege die Strandwache';
        const [bx, bz] = PL.beach;
        waves(G, q, [
          [['warrior', bx - 12, bz + 8], ['warrior', bx - 16, bz + 2], ['warrior', bx - 10, bz + 14], ['warcher', bx - 26, bz + 10]],
          [['warrior', bx - 24, bz + 16], ['warrior', bx - 28, bz + 6], ['warcher', bx - 34, bz + 14]],
        ], 'strand');
        G.objective(q.objText, 0, 7); G.markTag('strand'); G.music('battle');
        G.say([['hero', 'Sie haben uns kommen sehen. Gut so. Dann wissen sie wenigstens, wer sie besiegt hat.']]);
      },
      onKill(G, q, e) { if (q.onKill) q.onKill(e); },
    },
    {
      id: 'tor', title: 'Das Tor von Svartøy', ruhm: 30, cp: [-170, 225], island: true,
      start(G, q) {
        const [gx, gz] = PL.gate;
        const gate = buildGate(); gate.g.position.set(gx, heightAt(gx, gz), gz); G.addProp('gate', gate.g);
        const col = G.world.col.box(gx, gz, 3, 0.6, 0, 'quest');
        q.hp = 700; q.max = 700;
        G.addBreakable({ id: 'gate', x: gx, z: gz, r: 2.8, alive: true, hit: (d, heavy) => {
          const dmg = Math.round(d * (heavy ? 1.6 : 0.8)); q.hp -= dmg;
          G.fx.number(gate.g.position.clone().setY(gate.g.position.y + 3), String(dmg), heavy ? 'crit' : ''); G.snd.wood(); G.fx.burst(gate.g.position.clone().setY(gate.g.position.y + 2), '#8a6a42', 10, 3, 0.12, 0.6);
          gate.g.position.x = gx + (Math.random() - 0.5) * 0.15;
          G.objective(`Zerschlage das Tor (${Math.max(0, Math.round(100 * q.hp / q.max))} %)`);
          if (q.hp <= 0) {
            G.removeBreakable('gate'); col.on = false; G.snd.thud(); G.fx.shake = 0.8;
            gate.doors[0].rotation.y = 1.4; gate.doors[1].rotation.y = -1.4; G.fx.dust(gate.g.position.clone(), 40);
            G.toast('Das Tor ist gebrochen!', 'big'); q.finish();
          }
        } });
        G.spawn('warcher', gx - 8, gz - 6, { tag: 'torwache', alert: true }); G.spawn('warcher', gx + 8, gz - 6, { tag: 'torwache', alert: true });
        G.spawn('warrior', gx - 3, gz - 4, { tag: 'torwache', alert: true });
        G.objective('Zerschlage das Tor (100 %)'); G.setMarker(gx, gz - 1);
        G.hint('Schwere Schläge (Rechtsklick/K) richten am Tor viel mehr Schaden an.');
      },
    },
    {
      id: 'hrafn', title: 'Jarl Hrafn', ruhm: 150, cp: [-180, 236], island: true,
      start(G, q) {
        q.e = G.spawn('hrafn', PL.fortress[0], PL.fortress[1] + 2, { tag: 'boss', yaw: Math.PI });
        q.e.alert = false; q.e.aggro = 0;
        G.objective('Stelle dich Jarl Hrafn im Burghof'); G.markTag('boss');
        q.talked = false;
      },
      update(G, q) {
        const P = G.player.pos, e = q.e;
        if (!q.talked && Math.hypot(P.x - e.pos.x, P.z - e.pos.z) < 16) {
          q.talked = true;
          G.say([['hrafn', 'So. Eirik schickt mir ein Mädchen. Wie beleidigend.'], ['hero', 'Ein Mädchen, das größer ist als du.'], ['hrafn', '… Das ist ein Argument. Aber es wird dir nichts nützen!']], () => { e.alert = true; e.aggro = 40; G.boss(e); G.music('battle'); });
        }
        if (e.alive && e.alert) {
          if (!q.s1 && e.hp < e.maxHp * 0.55) { q.s1 = true; G.spawn('warrior', PL.fortress[0] - 10, PL.fortress[1] + 6, { tag: 'hilfe', alert: true, dropFood: true }); G.toast('Hrafn ruft Verstärkung!'); }
          if (!q.s2 && e.hp < e.maxHp * 0.25) { q.s2 = true; G.spawn('warcher', PL.fortress[0], PL.fortress[1] + 14, { tag: 'hilfe', alert: true, dropFood: true }); G.toast('Hrafn ruft Verstärkung!'); }
        }
      },
      onKill(G, q, e) {
        if (e.tag !== 'boss') return; G.boss(null); G.music('calm'); G.clearTag('hilfe');
        G.after(1.5, () => G.say([['narr', 'Jarl Hrafn ist besiegt. Svartøy wird nie wieder ein Handelsschiff überfallen.'], ['narr', '{name} segelt im Triumph nach Hause.']], () => {
          G.fade(() => { G.toIsland(false); }, 'Die Heimfahrt …', () => q.finish());
        }));
      },
    },
  ],
  5: [
    {
      id: 'winter', title: 'Der lange Winter', ruhm: 5, cp: PL.spawn,
      start(G, q) {
        G.say([['narr', 'Ein Winter, kälter als jeder zuvor, liegt über dem Fjord. Seit Wochen hört der Schnee nicht auf.']]);
        G.objective('Sprich mit Groa der Seherin'); G.markNPC('groa');
      },
      talk(G, q, id) {
        if (id !== 'groa') return false;
        G.say([['groa', 'Endlich bist du da, {name}. Die Runen haben es mir gezeigt.'], ['groa', 'Hrimthurs, der Frostriese, ist auf dem Jötunfjell erwacht. Seine Kälte ruft die Draugar, die Toten, aus ihren Gräbern.'], ['groa', 'Nur eine Kriegerin, groß wie ein Bär und stark wie ein Sturm, kann ihn bezwingen.'], ['hero', 'Na, dann passt das ja.'], ['groa', 'Geh zuerst durch den Pass im Nordosten. Die Draugar versperren den Weg.']], () => q.finish());
        return true;
      },
    },
    {
      id: 'pass', title: 'Draugar im Pass', ruhm: 40, cp: [110, -8],
      start(G, q) {
        q.objText = 'Besiege die Draugar im Pass';
        const [px, pz] = PL.pass;
        waves(G, q, [
          [['draugr', px - 4, pz - 6], ['draugr', px + 5, pz - 4], ['draugr', px, pz - 10]],
          [['draugr', px - 6, pz - 18], ['draugr', px + 6, pz - 16], ['draugr', px, pz - 22, { hpMul: 1.5, cfg: { scale: 2.3, name: 'Draugr-Anführer' } }]],
        ], 'pass');
        q.waveStarted = false;
        G.enemies.filter((e) => e.tag === 'pass').forEach((e) => { e.alert = false; e.aggro = 18; });
        G.objective(q.objText, 0, 6); G.markTag('pass');
      },
      onKill(G, q, e) { if (q.onKill) q.onKill(e); },
    },
    {
      id: 'runen', title: 'Die drei Runensteine', ruhm: 60, cp: PL.pass,
      start(G, q) {
        q.n = 0;
        G.say([['groa', '(Groas Stimme hallt in deinem Kopf) Erwecke die drei Runensteine am Berg. Ihr Licht bricht den Frostschild des Riesen.']]);
        [PL.rune1, PL.rune2, PL.rune3].forEach(([x, z], i) => {
          const r = buildRuneStone(true); r.g.position.set(x, heightAt(x, z), z); G.addProp('rune' + i, r.g); G.world.col.circle(x, z, 0.8, 'quest');
          G.spawn('draugr', x + 4, z + 3, { tag: 'runenwache', aggro: 15 }); G.spawn('draugr', x - 4, z + 2, { tag: 'runenwache', aggro: 15 });
          G.addInteract({ id: 'rune' + i, x, z, r: 2.6, label: 'Runenstein erwecken', use: () => {
            G.removeInteract('rune' + i);
            r.glow.color.set('#9fd4ff'); r.glow.emissive.set('#2f7dff'); r.glow.userData.baseEm.set('#2f7dff');
            G.fx.sparkle(r.g.position.clone().setY(r.g.position.y + 2), '#9fd4ff', 30); G.snd.ruhm();
            q.n++; G.objective('Erwecke die Runensteine', q.n, 3);
            q.lit = (q.lit || []).concat(i);
            if (q.n >= 3) G.after(1, () => G.say([['narr', 'Drei Lichtsäulen steigen in den Himmel. Vom Gipfel des Jötunfjell ertönt ein wütendes Brüllen.']], () => q.finish()));
          } });
        });
        G.objective('Erwecke die Runensteine', 0, 3);
      },
      update(G, q) {
        let best = null, bd = 1e9; const P = G.player.pos;
        [PL.rune1, PL.rune2, PL.rune3].forEach(([x, z], i) => { if ((q.lit || []).includes(i)) return; const d = Math.hypot(P.x - x, P.z - z); if (d < bd) { bd = d; best = [x, z]; } });
        if (best) G.setMarker(best[0], best[1]);
      },
    },
    {
      id: 'riese', title: 'Hrimthurs', ruhm: 300, cp: [150, -185],
      start(G, q) {
        const [ax, az] = PL.arena;
        q.e = G.spawn('giant', ax + 6, az - 12, { tag: 'boss', yaw: 2.6 });
        q.e.alert = false; q.e.aggro = 0;
        G.objective('Besiege Hrimthurs auf dem Jötunfjell'); G.markTag('boss');
      },
      update(G, q) {
        const P = G.player.pos, e = q.e;
        if (!q.talked && Math.hypot(P.x - e.pos.x, P.z - e.pos.z) < 30) {
          q.talked = true; G.snd.roar(); G.fx.shake = 0.6;
          G.say([['hrimthurs', 'WER WAGT ES, MEINEN SCHLAF ZU STÖREN? EIN WINZLING?'], ['hero', 'Winzling? Ich bin fast zwei Meter groß!'], ['hrimthurs', 'FÜR MICH BIST DU EINE AMEISE! ICH WERDE DICH ZERTRETEN!'], ['hero', 'Dann komm doch her, du Schneemann!']], () => { e.alert = true; e.aggro = 60; G.boss(e); G.music('battle'); G.hint('Achte auf die roten Kreise am Boden – dort schlägt der Riese gleich zu. Raus da!'); });
        }
        if (e.alive && e.alert && !e.phase2 && e.hp < e.maxHp * 0.5) {
          e.phase2 = true; G.snd.roar(); G.toast('Hrimthurs wird rasend!', 'big');
          for (let i = 0; i < 2; i++) G.spawn('draugr', PL.arena[0] - 10 + i * 20, PL.arena[1] + 16, { tag: 'hilfe', alert: true, dropFood: true });
        }
      },
      onKill(G, q, e) {
        if (e.tag !== 'boss') return; G.boss(null); G.clearTag('hilfe'); G.music('calm');
        G.after(2.5, () => { G.player.forceSize(2.0, 1.56); G.snd.grow(); G.fx.sparkle(G.player.pos.clone().setY(G.player.pos.y + 1.5), '#ffd34d', 50); G.toast('Größe: 2,00 m – Legende!', 'big'); });
        G.after(4, () => G.say([['narr', 'Mit einem letzten Donnern stürzt Hrimthurs in den Schnee. Die Wolken reißen auf, und zum ersten Mal seit Wochen scheint die Sonne.']], () => q.finish()));
      },
    },
  ],
};

// Versteckte Runensteine (Sammelobjekte)
export const HIDDEN_RUNES = [[-62, 44], [58, -56], [-112, -84], [-24, -124], [84, -128], [-150, -172], [64, -238], [-118, 22], [232, -46], [-196, -40], [-205, 232], [-150, 286], [140, -60], [-60, -230]];

// Holzstapel im Dorf (Kapitel 1, Bonus)
export const LOG_PILES = [[-30, 34], [-36, -12], [30, 32], [22, -8], [-19, 55]];

export function hrimName(id) { return { hrimthurs: 'Hrimthurs', ulfgar: 'Ulfgar Blutbart', hrafn: 'Jarl Hrafn', hero: null, narr: '' }[id]; }
export { buildShip, buildTable };
