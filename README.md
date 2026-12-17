# Saga der Schildmaid

Ein 3D-Wikinger-Rollenspiel im Browser, gebaut von Tobi für Amy. Man spielt
eine Kriegerin von ihrer Kindheit bis zur Legende: Sie beginnt mit sechs
Jahren und 1,10 m mit einem Holzschwert und wird mit jeder Heldentat größer,
breiter und stärker – am Ende ist sie eine zwei Meter große Schildmaid.

**Adresse:** https://finanzdienste.github.io/Saga/

Läuft im Browser am Laptop (Tastatur und Maus), lässt sich über „Als App
installieren“ auf dem Titelbildschirm als eigenes Programm installieren und
startet nach dem ersten Laden auch ohne Internet. Updates kommen von selbst,
der Spielstand bleibt dabei erhalten.

Keine Abhängigkeiten zur Laufzeit, kein Bauschritt. Three.js (0.187.0) und
die Schriften liegen im Repo, damit nichts von fremden Servern kommt.

## Wie es dazu kam (17.12.2026)

> Tobi: *„Ich will ein Wikinger computer oder PlayStation Spiel für meine
> Freundin bauen.“*

PlayStation geht als Hobbyprojekt nicht: Devkits gibt es nur für bei Sony
registrierte Entwickler. Deshalb ein Browserspiel.

> Tobi: *„es soll beginnen wenn sie so 6 ist und je mehr geile Sachen die macht
> desto größer und stärker und so Soll sie werden. Also es soll so ein
> rollenspiel sein wie Assassins creed oder so und am Ende soll sie so 2 Meter
> groß und breit sein. Und es soll halt viel um kämpfen usw gehen.“*

Auf Nachfrage: gespielt am **Laptop mit Tastatur**, den **Namen sucht sie
selbst aus (mit Vorschlägen)**, **3D wie Assassin's Creed** (also
Schulterperspektive, Low-Poly-Optik), **etwa eine Stunde** Spielzeit.

> Tobi: *„lass ne Version machen die ich Amy per link schicken kann und die wir
> immer aktualisieren können“* – *„Ich will die app nicht nur als artifact“*

Darum dieses Repo mit GitHub Pages wie bei den anderen Apps. Die Fassung als
Claude-Artefakt gibt es weiter (siehe unten), maßgeblich ist aber dieses Repo.

## Das Spiel

| Kapitel | Alter | Größe | Inhalt |
|---|---|---|---|
| 1 Kindheit | 6 | 1,10–1,26 m | Holzschwert bei Torvald, Übungskampf gegen Bjørn, Hühnerjagd, Steinheben (Minispiel), Fuchs verjagen |
| 2 Jugend | 12 | 1,45–1,60 m | Vaters Handaxt, Axtwerfen, Wölfe an der Weide, Keiler Grimborst, Bär |
| 3 Die junge Kriegerin | 16 | 1,68–1,78 m | Schwert und Schild, Überfall aufs Dorf, Räuberlager, Gefangene befreien, Ulfgar Blutbart |
| 4 Die Schildmaid | 20 | 1,82–1,90 m | Ernennung, Langschiff nach Svartøy, Strandlandung, Tor zerschlagen, Jarl Hrafn |
| 5 Die Legende | 25 | 1,92–2,00 m | Winter, Draugar im Pass, drei Runensteine, Frostriese Hrimthurs, Fest im Dorf |

**Wachstum:** Jede Aufgabe, jeder besiegte Gegner, jeder Holzstapel (Kapitel 1)
und jeder der 14 versteckten Runensteine bringt Ruhm. Der Ruhm im Kapitel
(`G.chRuhm` / `CHAPTERS[ch].goal`) schiebt Größe, Breite, Lebenspunkte und
Schaden zwischen den Werten in `HERO_STAGE` (js/models.js) und `STATS`
(js/entities.js) hoch. Nach dem Frostriesen springt sie auf 2,00 m.

**Steuerung am Handy** (seit Version 2): Daumen links aufsetzen und ziehen =
laufen (weit ziehen = rennen), rechts wischen = umsehen, Knöpfe rechts unten
Schlag, Schwer, Rolle, Block (halten), Axt, Wut, bei Personen ein
Reden-Knopf unten in der Mitte, oben rechts Pause. Erkannt wird das Handy an
`(pointer: coarse)` oder an der ersten Berührung (`js/touch.js`); dann werden
auch die Hinweise in Handy-Sprache übersetzt (`touchText`), und Schatten und
Auflösung sind etwas sparsamer. Querformat empfohlen.

**Steuerung am Laptop:** WASD laufen, Maus umsehen, Shift rennen, Leertaste Rolle,
Linksklick/J Schlag (Kombo), Rechtsklick/K schwerer Schlag, Q/L blocken
(Parade bei genauem Timing), F Wurfaxt (ab Kapitel 2), R Berserkerwut (ab
Kapitel 3), E reden/benutzen, Pfeiltasten Kamera, Esc Pause.

**Schwierigkeit:** eher freundlich. Fällt sie, geht es am Kontrollpunkt der
Aufgabe weiter; ein Boss bekommt dann nur 35 % seiner Lebenspunkte zurück, nicht
alles (`revive()` in js/main.js). Rote Kreise am Boden kündigen schwere Angriffe
an, rot blinkende Gegner holen gerade aus.

## Handy-Steuerung (Version 2, 17.12.2026)

> Tobi: *„Mach das Artifact so dass man auch mit dem Handy steuern kann“*

**Vorher** ging das Spiel nur mit Tastatur und Maus. **Jetzt** gibt es die
Touch-Steuerung oben; sie gilt hier und im Artefakt. Während Dialogen sind die
Kampfknöpfe ausgeblendet, Tippen schaltet den Dialog weiter. Test:
`tests/spiel.test.mjs` („Handy: …“) mit `hasTouch` und 844×390.

## Dateien

- `index.html` – Oberfläche (Titel, Heldin-Erstellung, HUD, Dialoge, Menüs)
- `js/main.js` – Spielschleife, Kamera, Eingabe, Kapitel, Speichern, `FASSUNG`
- `js/world.js` – Gelände (Höhenfunktion), Dorf, Lager, Insel, Bäume, Kollisionen, Orte `PL`
- `js/models.js` – Figuren aus Quadern (Mensch, Tiere, Huhn), Waffen, Schiff, Requisiten, `HERO_STAGE`
- `js/entities.js` – Heldin, Gegnertypen `ETYPES` mit KI, NPCs, Geschosse, Essen
- `js/quests.js` – alle Kapitel, Aufgaben und Dialoge, NPCs je Kapitel
- `js/touch.js` – Handy-Steuerung (Stick, Wischen, Knöpfe) und Hinweise in Handy-Sprache
- `js/fx.js`, `js/audio.js` – Effekte und Klänge (alles erzeugt, keine Dateien)
- `sw.js` – Service Worker: erst Netz, dann Vorrat
- `vendor/` – Three.js 0.187.0 (MIT), `fonts/` – Cinzel und Alegreya Sans (OFL)

## Spielstand

`localStorage` unter `saga-schildmaid-v1`: Name, Aussehen, Kapitel, Aufgabe,
Ruhm, gefundene Runen, Statistik. Gespeichert wird nach jeder Aufgabe, beim
Pausieren und alle 25 Sekunden. **Bei Änderungen muss ein alter Spielstand
weiter laden** – Felder nur ergänzen, Aufgaben-Reihenfolge in einem Kapitel nur
hinten erweitern, sonst springt Amy an die falsche Stelle.

## Ändern und ausliefern

1. Ändern, dann `FASSUNG` in `js/main.js` und `VERSION` in `sw.js` zusammen
   hochzählen (1 ↔ s1, 2 ↔ s2, …). Neue Dateien in `SHELL` eintragen.
2. `npm test` (Playwright; lokal mit `CHROME=/usr/bin/google-chrome npm test`).
   Der Test prüft Fassung/VERSION, startet das Spiel, erfüllt die erste Aufgabe,
   lädt neu (Spielstand) und startet ohne Netz.
3. Push auf `main` → GitHub Pages. Live prüfen: `sw.js` von der Adresse laden
   und `VERSION` vergleichen.
4. Das Artefakt auf claude.ai ggf. nachziehen: dort lädt `index.html` Three.js
   von `cdn.jsdelivr.net/npm/three@0.187.0`, weil ein Artefakt keine fremden
   Bibliotheksdateien mitbringt.

Das Artefakt: https://claude.ai/artifact/C95QuGQzQ8HxDyGugnFafY – dort lädt
`index.html` Three.js vom CDN und die Schriften von Google Fonts, hat kein
Manifest und registriert keinen Service Worker (main.js registriert ihn nur,
wenn es `link[rel=manifest]` gibt – im Repo ist das immer der Fall).

Mit `?debug` in der Adresse hängt das Spiel `window.__saga` an (Schritte ohne
Echtzeit rechnen, Figuren versetzen) – nur für Tests.

## Offen (Stand 17.12.2026)

> Tobi, 17.12.2026: *„Okay jetzt haben wir ja ne Grundlage. Jetzt können wir
> daraus ein richtiges game machen.“*

Weiter geht es in Claude Code mit diesem Repo. Was „richtiges Game“ heißt, ist
noch nicht entschieden – zuerst Vorschläge zum Auswählen machen. Bekannt:

- Noch nie auf einem echten Handy oder Laptop gespielt, nur im Test-Browser
  ohne Grafikkarte. Bildrate auf echten Geräten unbekannt.
- Balancing nur mit einer Test-Heldin geprüft, die stumpf zuschlägt (Bosse
  ab Kapitel 3 knapp, Hrafn und Riese ohne Ausweichen nicht zu schaffen).
- Figuren sind Quader ohne echte Animationen; keine Musikdateien, Klänge
  sind erzeugt.
- Kein Springen, Klettern, Reiten; keine Karte, kein Inventar.

## Versionen

- **1** (17.12.2026): erste Fassung, alle fünf Kapitel, installierbar und offline (nur als Artefakt ausgeliefert).
- **2** (17.12.2026): Handy-Steuerung; erste Fassung in diesem Repo.
