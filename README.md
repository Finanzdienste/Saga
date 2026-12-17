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

## Echte Animationen und Wucht im Kampf (Version 3, 17.12.2026)

> Tobi hat aus den Vorschlägen gewählt: *„Echte Animationen“* (Figuren mit
> Gelenken statt starrer Quader, weiches Laufen, Schwung beim Schlag, Rolle,
> Treffer, Fallen, Zopf und Umhang schwingen mit) und *„Wucht im Kampf“*
> (Einfrieren beim Treffer, Kamerawackeln, Funken, Staub, Zeitlupe beim letzten
> Schlag gegen einen Boss).

**Vorher** bestanden alle Figuren aus Quadern, die als Ganzes kippten; Arme und
Beine pendelten nach einer Sinuskurve, ein Schlag war eine weiße Ringscheibe vor
der Heldin, Treffer zeigten nur ein paar Würfel. Nur der schwere Schlag hielt das
Spiel kurz an, und das Wackeln war zufälliges Zittern.

**Jetzt** (`js/models.js`, `js/fx.js`, `js/entities.js`, `js/main.js`):
- Figuren aus abgerundeten, sich verjüngenden Gliedern mit Schulter, Ellbogen,
  Hüfte, Knie und Fuß, Augen mit Lidschlag, Brauen, Nase. Gleichfarbige Teile
  eines Glieds werden zu einem Netz verschmolzen (weniger Zeichenaufrufe fürs Handy).
- Bewegung: Gang mit Schrittlänge je nach Tempo, Becken senkt sich beim
  Aufsetzen, Gewicht wechselt im Stand, Atmen. Schläge sind Schlüsselbilder
  (Ausholen, Durchziehen, Nachschwingen), weich überblendet. Kampfhaltung, wenn
  ein Gegner wach ist; der Kopf schaut zum Gegner oder zur Person, mit der man
  spricht. Zöpfe und Umhang federn nach, Sterben knickt erst in den Knien ein.
- Wucht: jede Klinge zieht eine Schwungspur; Treffer halten das Spiel kurz an
  (leicht 0,05 s, dritter Kombo-Schlag 0,07 s, schwer 0,1 s, besiegter Gegner
  0,09 s), Trefferblitz und Funken auf der getroffenen Seite. Schwere Schläge
  und Sprünge der Bosse schicken eine Druckwelle über den Boden. Besiegte rutschen
  in Schlagrichtung weg. Der letzte Schlag gegen einen Boss läuft 1,7 s in
  Zeitlupe mit engerem Bild. Die Kamera schwingt weich und kippt leicht statt zu
  zittern. Der Frostriese lässt bei jedem Schritt den Boden beben, Schritte sind
  zu hören, beim Rennen staubt es, im Norden stiebt Schnee.

**Warum so:** Die Wucht kommt von der Zeit (kurzes Anhalten), nicht von mehr
Schaden; die Kampfwerte sind unverändert. Geprüft in `tests/spiel.test.mjs`
(„Wucht im Kampf: …“): Schwungspur mit Punkten, Trefferstopp, Rutschen,
Zeitlupe, Schritte – gegen Version 2 rot.

## Dateien

- `index.html` – Oberfläche (Titel, Heldin-Erstellung, HUD, Dialoge, Menüs)
- `js/main.js` – Spielschleife, Kamera, Eingabe, Kapitel, Speichern, `FASSUNG`
- `js/world.js` – Gelände (Höhenfunktion), Dorf, Lager, Insel, Bäume, Kollisionen, Orte `PL`
- `js/models.js` – Figuren mit Gelenken und Bewegungsabläufen (Mensch, Tiere, Huhn), Waffen, Schiff, Requisiten, `HERO_STAGE`
- `js/entities.js` – Heldin, Gegnertypen `ETYPES` mit KI, NPCs, Geschosse, Essen
- `js/quests.js` – alle Kapitel, Aufgaben und Dialoge, NPCs je Kapitel
- `js/touch.js` – Handy-Steuerung (Stick, Wischen, Knöpfe) und Hinweise in Handy-Sprache
- `js/fx.js`, `js/audio.js` – Effekte (Funken, Schwungspuren, Trefferblitze, Druckwellen) und Klänge (alles erzeugt, keine Dateien)
- `sw.js` – Service Worker: erst Netz, dann Vorrat
- `vendor/` – Three.js 0.187.0 (MIT), `fonts/` – Cinzel und Alegreya Sans (OFL)

## Spielstand

`localStorage` unter `saga-schildmaid-v1`: Name, Aussehen, Kapitel, Aufgabe,
Ruhm, gefundene Runen, Statistik. Gespeichert wird nach jeder Aufgabe, beim
Pausieren und alle 25 Sekunden. **Bei Änderungen muss ein alter Spielstand
weiter laden** – Felder nur ergänzen, Aufgaben-Reihenfolge in einem Kapitel nur
hinten erweitern, sonst springt Amy an die falsche Stelle.

> Tobi, 17.12.2026: *„Okay wenn ich jetzt den link an Amy schicke: können wir
> die app auf ihrem Handy immer weiter aktualisieren ohne dass ihr speicherstand
> verloren geht?“*

Ja: Updates lädt der Service Worker beim nächsten Öffnen mit Netz, der
Spielstand liegt getrennt davon und bleibt. Verloren geht er nur, wenn Amy die
Websitedaten löscht, privat surft, einen anderen Browser nimmt oder – auf dem
iPhone – die Seite 7 Tage nicht öffnet, ohne dass sie auf dem Home-Bildschirm
liegt. **Darum:** Link öffnen, „Zum Home-Bildschirm“. Seit Version 3 bittet das
Spiel beim Start einer Saga zusätzlich um dauerhaften Speicher
(`navigator.storage.persist()` in `askPersist`, `js/main.js`).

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

## Fahrplan zum „richtigen Game“ (ab 17.12.2026)

> Tobi, 17.12.2026: *„Okay jetzt haben wir ja ne Grundlage. Jetzt können wir
> daraus ein richtiges game machen.“* – *„Schlag mir zuerst die größten
> Verbesserungen vor (Grafik, Animationen, Kampf, Inhalt, Story, Handy) – als
> Auswahl zum Anklicken – und leg erst los, wenn ich gewählt habe“*

Vorgeschlagen wurden 16 Punkte in vier Gruppen; **Tobi hat alle 16 gewählt.**
Sie kommen nacheinander als eigene Versionen, damit Amy schnell etwas Neues
sieht und ein Fehler nur eine Stelle betrifft. Erledigtes wird hier abgehakt
und bekommt unten einen eigenen Abschnitt.

| Version | Inhalt | Stand |
|---|---|---|
| 3 | Echte Animationen (Gelenke, weiche Übergänge, Zopf/Umhang), Wucht im Kampf (Trefferstopp, Wackeln, Funken, Zeitlupe) | erledigt |
| 4 | Ein Spielstand auf Handy, iPad und Laptop, abgeglichen über Tobis Supabase (Tobis Wunsch vom 17.12., vorgezogen) | offen |
| 5 | Vorspann: erwachsene Amy gegen einen Drachen, Kamerafahrt, Standbild mit Untertitel, dann beginnt sie als Kind (Tobis Wunsch vom 17.12., vorgezogen) | offen |
| 6 | Anvisieren + faire Bosse mit Phasen, Schwierigkeitsgrade, drei Spielstände | offen |
| 7 | Flüssig am Handy: Grafik passt sich an, Zielhilfe, größere Knöpfe, Vibration | offen |
| 8 | Schönere Welt (Gras, Wasser, Wolken, Licht je Kapitel), Musik (erzeugt, offline) | offen |
| 9 | Karte und Kompass, weitere Zwischensequenzen (Kapitel, Bosse, Ende) | offen |
| 10 | Ausrüstung + Inventar (sichtbar, Truhen, Schmied), Fähigkeiten-Baum | offen |
| 11 | Mehr Gegnerarten (Bogenschützen, Schildträger, Leitwolf, Draugar-Magier), Springen und Klettern | offen |
| 12 | Gefährten und Story (Wolf, Rivale, Erzählerin, Ende), Nebenaufgaben + Reiten | offen |

## Offen (Stand 17.12.2026)

Bekannt:

- Noch nie auf einem echten Handy oder Laptop gespielt, nur im Test-Browser
  ohne Grafikkarte. Bildrate auf echten Geräten unbekannt.
- Balancing nur mit einer Test-Heldin geprüft, die stumpf zuschlägt (Bosse
  ab Kapitel 3 knapp, Hrafn und Riese ohne Ausweichen nicht zu schaffen).
- Keine Musikdateien, Klänge sind erzeugt; Musik kommt in Version 8.
- Die Bewegungen der Figuren (Version 3) sind nur auf Standbildern und im
  Test-Browser angesehen, nicht im flüssigen Spiel auf einem Gerät.
- Kein Springen, Klettern, Reiten; keine Karte, kein Inventar.

## Versionen

- **1** (17.12.2026): erste Fassung, alle fünf Kapitel, installierbar und offline (nur als Artefakt ausgeliefert).
- **2** (17.12.2026): Handy-Steuerung; erste Fassung in diesem Repo.
- **3** (17.12.2026): Figuren mit Gelenken und echten Bewegungen, Wucht im Kampf, Bitte um dauerhaften Speicher.
