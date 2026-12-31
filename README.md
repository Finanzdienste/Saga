# Saga der Schildmaid

Ein 3D-Wikinger-Rollenspiel im Browser, gebaut von Tobi für Amy. Man spielt
eine Kriegerin von ihrer Kindheit bis zur Legende: Sie beginnt mit sechs
Jahren und 1,10 m mit einem Holzschwert und wird mit jeder Heldentat größer,
breiter und stärker – am Ende ist sie eine zwei Meter große Schildmaid.
Eine neue Saga beginnt mit einem Vorspann, in dem sie als Erwachsene gegen
einen Drachen kämpft; dann springt die Geschichte zurück in ihre Kindheit.

**Adresse:** https://finanzdienste.github.io/Saga/

Läuft im Browser am Laptop (Tastatur und Maus) und am Handy oder Tablet
(Touch). „Als App installieren“ auf dem Titelbildschirm erklärt, wie man sie
auf den Home-Bildschirm oder als Programm holt; am Handy kommt das Fenster beim
ersten Start von selbst. Nach dem ersten Laden startet sie auch ohne Internet. Updates kommen von selbst,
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

## Hühner, Installieren und Amys Aussehen (Version 4, 17.12.2026)

### Hühnerjagd

> Tobi, 17.12.2026: *„Bei der Übung vorhin sind die Hühner übrigens irgendwie
> immer despawnt wenn man sich genähert hat ohne dass es als gefangen gezählt
> hat. Außerdem sah das laufen mega ulkig aus“* – und nach der ersten Erklärung:
> *„Nein, es ist wie ich gesagt hab, der Zähler oben rechts war sichtbar und ist
> nicht hochgesprungen.“*

**Ursache:** Das Huhn floh geradeaus vor Amy her und blieb etwa 2,5 m vor ihr.
Aus der tiefen Kamera hinter Amy lag es genau hinter ihrem Körper, sah also
„verschwunden“ aus, und weil es gleich schnell war, kam Amy nie nah genug heran
(Fangabstand 0,45 m). Gezählt wurde deshalb nichts. Nachgestellt im Test-Browser:
in Version 2 hing die Jagd 8 s lang bei 2,6 m Abstand.

**Jetzt** (`js/entities.js`, `js/quests.js`, `js/models.js`, `js/main.js`):
- Über jedem noch freien Huhn schwebt eine goldene Raute, die immer obenauf
  gezeichnet wird, auch durch Amy und Häuser hindurch.
- Hühner fliehen schräg zur Seite statt geradeaus und werden nach 2,6 s Flucht
  müde („japs!“): 1,6 s bleiben sie stehen.
- Fangabstand 0,9 m statt 0,45 m. Beim Fangen springt der Zähler sofort und
  pulsiert, groß erscheint „Huhn gefangen! n von 6“, Amy hält das zappelnde Huhn
  über den Kopf, dann landet es mit Glitzern im Stall.
- Neues Huhn: runder Körper, Flügel klappen seitlich auf (vorher drehten sie wie
  ein Propeller), Schwanzfedern, Kamm, Kniegelenk, Kopf ruckt beim Laufen.
- Der Staub beim Rennen ist kleiner (vorher große Wolken bei jedem Schritt).

**Geprüft:** `tests/spiel.test.mjs`, „Hühnerjagd: …“: alle sechs Hühner nur
gehend gefangen, Raute über jedem, Zähler und Meldung sofort, Huhn hochgehalten,
danach im Stall. Gegen Version 3 rot.

### Installieren als App

> Tobi, 17.12.2026: *„Kann ich Amy schon den link schicken? Natürlich mit Pop up
> wie sies auf ihrem Handy installiert und so“* – *„Also in der app solls in Pop
> up geben“*

**Vorher** gab es nur in Chrome am Laptop einen Knopf „Als App installieren“.
**Jetzt** öffnet sich auf Handy und Tablet beim ersten Start ein Fenster „Saga
aufs Handy holen“ mit den Schritten für das jeweilige Gerät: iPhone/iPad in
Safari (Teilen → Zum Home-Bildschirm, mit dem Hinweis, die Saga danach nur noch
über das Symbol zu starten), Chrome auf dem iPhone, Android (Knopf „Jetzt
installieren“ oder ⋮ → App installieren), Samsung-Browser, Mac-Safari (Ablage →
Zum Dock), Chrome/Edge am Laptop, und in WhatsApp/Instagram der Hinweis, den
Link erst in Safari oder Chrome zu öffnen. „Später“ schließt es, „Nicht mehr
anzeigen“ merkt sich das (`saga-install-nein`). Der Knopf „Als App
installieren“ im Titel öffnet es jederzeit wieder; ist die Saga installiert,
verschwindet er. **Warum:** Nur vom Home-Bildschirm aus bleibt der Spielstand
auf dem iPhone sicher (siehe Spielstand). **Geprüft:** „Installieren: …“.

### Amys Aussehen und der Figurenbauer

> Tobi, 17.12.2026 (mit Fotos von Amy): *„Das ist Amy. Die Figur soll möglichst
> aussehen wie sie. Außerdem soll beim Figurenkonfigurator rechts die Figur
> sichtbar sein damit man sehen kann wie sich Entscheidungen zu Hautfarbe usw
> auswirken. Außerdem soll man später seine Outfits wechseln können usw.
> Kleidung kann ja auch Items sein usw. Wir können ja ne dark Romance love Story
> mit einem Charakter namens Tobi einbauen der iwie meine Eigenschaften hat oder so“*

**Die Fotos liegen nicht im Repo** (es ist öffentlich); übernommen sind nur
Merkmale: lange, lockige, kastanien- bis kupferbraune Haare, helle Haut mit
Sommersprossen, graublaue Augen, rundes, weiches Gesicht, volle Lippen.

**Vorher:** blonde Zöpfe als Voreinstellung, fünf Haarfarben, fünf Hauttöne;
die Figur stand halb hinter dem Feld, am Handy ganz verdeckt, oft stand ein
Dorfbewohner davor.

**Jetzt** (`js/models.js`, `js/main.js`, `index.html`):
- Neue Frisur „Lange Locken“ (Lockenkranz, fünf Lockensträhnen, die nach
  Kapitel länger werden und beim Laufen federn), Haarfarben Kastanie und Kupfer,
  Augenfarbe (graublau, blau, grün, braun) mit Pupille, Sommersprossen,
  weicheres Frauengesicht mit Lippen, freundlichen Brauen und hellem Kinn.
- **Voreinstellung ist Amy**: Locken, Kastanie, helle Haut, graublaue Augen,
  Sommersprossen.
- Figurenbauer: Die Figur steht groß im freien Teil des Bildschirms, am Laptop
  und Handy quer rechts neben dem Feld, am Handy hochkant darüber. Jede Wahl
  baut sie sofort neu. Umschalter Kind/Jugend/Erwachsen zeigt, wie sie
  aufwächst; Ziehen dreht die Figur. Dorfbewohner sind solange ausgeblendet.
- Alte Spielstände ohne Frisur/Augen laden weiter mit den Zöpfen von früher.

**Geprüft:** „Figurenbauer: …“ (in drei Bildschirmgrößen: Figur ganz im Bild
und neben bzw. über dem Feld, Wahl baut neu, Aussehen im Spielstand) und „alter
Spielstand ohne Frisur und Augen lädt weiter“.

**Für später notiert:** Outfits wechseln und Kleidung als Gegenstände kommen
mit Ausrüstung und Inventar (Fahrplan: Version 14). Die Liebesgeschichte mit einer Figur
„Tobi“ kommt mit Gefährten und Story (Fahrplan: Version 16): nur mit der erwachsenen
Heldin, düster-romantisch, aber nicht explizit; Tobis Eigenschaften fragen wir
dann bei ihm ab.

## Ein Spielstand auf allen Geräten (Version 5, 17.12.2026)

> Tobi, 17.12.2026: *„Lass machen dass sie sowohl auf Handy, ipad und Laptop
> zocken kann und es ein spielstand ist der sich zwischen den Geräten
> synchronisiert“* – gewählt: *„Dein Supabase“* (neue Tabelle in seinem Projekt,
> Gerät einmal mit einem geheimen Code verbinden, danach gleicht es von selbst
> ab, offline spielt sie weiter, keine Anmeldung für Amy).

**Vorher** lag der Spielstand nur im Browser des einen Geräts.

**Jetzt** (`js/sync.js`, `js/main.js`, `index.html`):
- Jedes Gerät bekommt beim ersten Speichern einen Code aus 12 Zeichen (ohne
  I, O, 0, 1, z. B. `K7QM-XR4P-2HTB`). Nach jedem Speichern wird der Stand nach
  2,5 s hochgeladen, beim Start, beim Zurückkommen in die App und wenn das Netz
  wiederkommt wird abgeglichen. Ohne Netz geht alles weiter wie bisher, im
  Titel steht dann „gerade kein Netz, wird später abgeglichen“.
- Titel und Pause: **„Auf allen Geräten spielen“** zeigt den Code, „Link an ein
  anderes Gerät schicken“ (Teilen-Menü oder Kopieren, Link `…/Saga/#code=…`) und
  ein Feld, um einen Code von einem anderen Gerät einzugeben. Wer den Link
  öffnet, hat sofort dieselbe Saga.
- **Wer gewinnt:** Fortschritt (vollendet, Kapitel, Aufgabe, Ruhm, Spielzeit;
  `rang()` in `js/sync.js`). Eine bewusst neu begonnene Saga ersetzt die alte
  überall (`gen` = Beginn der Saga); darum fragt „Neue Saga beginnen“ jetzt
  vorher nach. Gibt man einen Code ein und auf beiden Seiten liegt eine andere
  Saga, fragt das Spiel, welche bleiben soll. Ist ein anderes Gerät weiter,
  während man spielt, fragt es „Dort weiterspielen?“.
- **iPhone/iPad:** Die App auf dem Home-Bildschirm hat einen eigenen Speicher,
  getrennt von Safari. Darum fragt die frisch installierte App beim ersten Start
  nach dem Code, und das Installations-Pop-up zeigt den Code gleich mit an.
- Alte Spielstände (ohne `gen`) laden weiter und bekommen beim Start einen Code.

**Server** (Tobis Supabase „Finanzdienste's Project“, EU, Migration
`saga_spielstaende`; Abschrift in `supabase/saga_spielstaende.sql`): Tabelle
`public.saga_spielstaende` (RLS an, keine Richtlinien, für `anon` gesperrt),
gespeichert wird nur die SHA-256 des Codes. Zugriff nur über
`saga_laden(code)` und `saga_speichern(code, daten, gen, rang, fassung)`, die
die Regel oben auf dem Server prüfen. In `alt` bleibt der Stand vor der letzten
neu begonnenen Saga (zum Zurückholen von Hand). Höchstens 2000 Codes, 32 KB je
Stand. Der öffentliche Schlüssel im Code ist der „publishable key“; er erlaubt
nur diese zwei Funktionen.

**Warum so:** Keine Anmeldung für Amy, wie in Tobis anderen Apps über einen
geheimen Code und Funktionen statt Tabellenzugriff. „Fortschritt gewinnt“ statt
„zuletzt gespeichert gewinnt“, damit ein altes Gerät mit falscher Uhr oder
ohne Netz nie Fortschritt überschreibt.

**Geprüft:** `tests/spiel.test.mjs`, „Auf allen Geräten: …“ (zwei Tests mit
nachgebauten Supabase-Funktionen: Laptop spielt, Handy holt per Link, das
weitere Gerät gewinnt, ohne Netz weiter, Rückfrage vor neuer Saga, Code
eingeben mit Auswahl). Alle anderen Tests sperren Supabase, damit nie in die
echte Tabelle geschrieben wird. Die Funktionen selbst am 17.12.2026 einmal mit
einem Test-Code gegen den echten Server geprüft (danach gelöscht).

## Drachen-Vorspann (Version 6, 17.12.2026)

> Tobi, 17.12.2026: *„Lass das game mal starten mit soner übelst geilen 3d
> Szene wo Amy erwachsen ist und gegen nen Drachen kämpft. Also Sone
> kamerafahrt. Und als Untertitel "Well, You probaly be wondering how i Ended up
> in this Situation. Well, let me explain" und dann geht halt das Spiel so los
> und sie ist n kind und so“*

**Vorher** begann eine neue Saga nach dem Figurenbauer sofort mit der
Kapitelkarte und Amy als Kind.

**Jetzt** (`js/intro.js`, Drache `Dragon` in `js/models.js`, Klänge in
`js/audio.js`, Ablauf in `js/main.js`, Bild in `index.html`): Nach „Die Saga
beginnt“ läuft ein Film von gut 20 Sekunden mit Kinobalken, in der Arena am
Berg bei Abendrot, mit Amy als Erwachsene (Aussehen aus dem Figurenbauer, ohne
Umhang):
1. Der Drache kreist über der brennenden Arena und fliegt über die Kamera
   hinweg (Schatten am Boden, Flügelschläge, Horn, Kampfmusik).
2. Er landet (Beben, Staub), bäumt sich auf und brüllt.
3. Feueratem: Amy hält den Schild hinein, die Flammen spritzen seitlich an
   ihr vorbei, sie wird ein Stück zurückgeschoben; danach brennt es um sie.
4. Sie rennt auf ihn zu und springt mit erhobener Axt; Zeitlupe, die Kamera
   fährt seitlich herum.
5. **Standbild** im Sprung: Plattenkratzer, Musik bricht ab, weißer Blitz,
   Sepia, und der Untertitel tippt sich: *„Well, you're probably wondering how
   I ended up in this situation.“* – *„Well, let me explain …“*
6. Schwarz, *„Viele Jahre früher …“*, dann beginnt Kapitel 1 mit Amy als Kind.

Den Untertitel hat Tobi auf Englisch geschrieben; er bleibt Englisch,
Rechtschreibung leicht geglättet („probaly be wondering how i Ended up“ →
„you're probably wondering how I ended up“). Text in `INTRO_TEXT`.

- **Überspringen:** Knopf oben rechts, oder Escape, Enter, Leertaste.
- **Noch einmal ansehen:** im Titel unten „▶ Vorspann ansehen“ (legt keinen
  Spielstand an, danach wieder Titel).
- Der Drache ist wie alle Figuren im Spiel erzeugt: Hals, Schwanz, Beine und
  Flügel als Gelenkketten, die Flughaut wird jedes Bild aus den Knochen neu
  gespannt. Feuer, Rauch und Glut sind eine Punktwolke mit einem Zeichenaufruf.
  Keine Dateien, läuft offline.
- Am Handy hochkant rückt die Kamera weiter weg, damit Drache und Heldin ins
  Bild passen.

**Warum so:** Der Film zeigt gleich, wohin die Saga führt (die Legende des
Nordens), und der Sprung zurück erklärt, warum sie als Kind anfängt. Die Arena
am Berg ist der größte freie Platz der Welt; nichts wird neu geladen, darum
startet der Film ohne Wartezeit.

**Geprüft:** `tests/spiel.test.mjs`, „Vorspann: erwachsene Amy gegen den
Drachen …“ (Drache fliegt erst hoch, Feueratem mit vielen Flammen, Amy hält den
Schild, springt, Standbild steht still, Untertitel vollständig, „Viele Jahre
früher …“, danach Kapitel 1 als Kind, Spielstand angelegt) und „Vorspann:
überspringen per Knopf und Taste, vom Titel aus noch einmal ansehen“. Die
übrigen Tests überspringen den Vorspann (`vorspannWeg`). Bilder in vier
Bildschirmgrößen im Test-Browser angesehen.

## Tobi sieht, ob gespielt wird (Version 7, 18.12.2026)

> Tobi, 18.12.2026: *„Ich will das Wikinger Spiel, also obs genutzt wird usw
> auch in der Master Übersicht haben“*

**Vorher** stand das Spiel nicht in Tobis Übersicht „Meine Apps“
(https://finanzdienste.github.io/Apps/, Repo Finanzdienste/Apps).

**Jetzt** steht es dort als Karte „Saga der Schildmaid“: wann zuletzt
gespielt, wie weit (Kapitel, Aufgabe, Spielzeit, Version) und aufgeklappt die
Spielzeiten je Tag. Das Spiel selbst schickt dafür nichts Neues – es ist der
Abgleich aus Version 5. Ein Trigger in Supabase (`saga_nutzung`, definiert im
Repo Apps, `tools/apps-uebersicht.sql`) merkt sich bei jedem Abgleich je zwei
Minuten Uhrzeit, Spielzeit, Kapitel und Aufgabe. Er fängt jeden eigenen
Fehler ab; am Speichern und an `saga_laden`/`saga_speichern` ändert sich
nichts.

**Im Spiel** steht im Fenster „Auf allen Geräten spielen“ unter der
Erklärung: „Tobi sieht in seiner Übersicht, wann und wie weit gespielt
wird.“ (`#syncTobi` in `index.html`). Gefragt wird nicht – wie bei Frag mal
sind es nur Zeitpunkte und Fortschritt.

**Geprüft:** `tests/spiel.test.mjs`, „Auf allen Geräten: Code eingeben …“
(der Satz steht sichtbar im Fenster). Die Übersicht prüft
`tests/test-apps.mjs` im Repo Apps.

## Grafik-Sprung, Anvisieren, faire Bosse, Schwierigkeit (Version 8, 18.12.2026)

> Tobi, 18.12.2026: *„also ich hab online schon leute gesehen die mit KI Spiele
> auf assasins creed niveau programmiert haben“* – gewählt u. a. „Grafik-Sprung“;
> zur Reihenfolge: *„Lass doch beides gleichzeitig machen oder nicht?“* Darum
> bringt diese Version den Grafik-Sprung **und** Anvisieren, faire Bosse und
> Schwierigkeitsgrade (aus Tobis erster Wahl vom 17.12.).

### Grafik

**Vorher:** Das Bild ging ohne Nachbearbeitung auf den Bildschirm, helle
Stellen schnitten hart ab. Der Himmel war ein Farbverlauf ohne Sonne, die
Wolken waren eckige Klötze („wie schwebende Steine“), das Wasser war eine
flache, gleichmäßig blaue Fläche, deren Wellen der Prozessor jedes Bild neu
rechnete. Der Boden war glatt einfarbig, Schatten hatten harte Kanten.

**Jetzt:**
- `js/post.js`, die **Nachbearbeitung**. Helles leuchtet, zum Beispiel Sonne,
  Feuer, Augen der Draugar und das Ziel-Zeichen. Dazu kommen eine Farbstimmung
  je Kapitel (`GRADE`: Morgen, Mittag, Abendrot, grauer Svartøy-Himmel,
  Winter, Vorspann), ein leicht dunkler Rand und eine weiche Schulter statt
  harten Abschneidens. Auf hoher Stufe wird die Ferne leicht unscharf.
  - Die Nachbearbeitung ist selbst geschrieben, statt die Zusatzteile von
    Three.js zu nehmen. So braucht sie weniger Durchgänge (billiger am Handy),
    steckt in einer Datei und liegt offline im Vorrat.
  - Erst ausprobiert und verworfen: die Tonkurve „Neutral“ von Three.js. Sie
    färbte das Gras gelb-giftgrün. Unterhalb der Schulter bleiben die Farben
    jetzt wie vorher.
- `js/natur.js`, die **Welt**:
  - **Himmel** mit Sonnenscheibe, Hof und Dunst am Horizont.
  - **Weiche Wolken** aus vielen Sprites, im Abendrot orange getönt.
  - **Wasser:** Die Wellen laufen auf der Grafikkarte. Es spiegelt Himmel und
    Sonne (Glitzern) und ist türkis im Flachen, dunkel in der Tiefe. Am Ufer
    gibt es Schaum mit Brandung. Die Tiefe kommt aus einer Höhenkarte des
    Geländes.
  - **Wogendes Gras:** nur auf grünem Boden, nicht auf Wegen, am Strand, am
    Fels oder in Häusern. Es weicht der Heldin aus und fehlt im Winter.
  - **Bodenstruktur:** feines Rauschen auf dem Gelände.
- **Weiche Schatten** (`sun.shadow.radius`).

**Grafikstufen:** Das Spiel misst die Bildrate selbst (`AutoQuality` in
`js/post.js`).

| Stufe | Kantenglättung | Leuchten | Ferne unscharf | Schatten | Gras |
|---|---|---|---|---|---|
| hoch (Laptop) | 4x | ja | ja | 2048 | dicht |
| mittel (Handy/Tablet zum Start) | 2x | ja | nein | 1024 | weniger |
| niedrig | – | aus | nein | aus | aus |

- Unter 45 Bildern pro Sekunde geht es eine Stufe herunter, unter 28 noch eine.
- Nach oben geht es nur, wenn es lange glatt lief. Eine Stufe, die einmal
  ruckelte, wird nicht wieder versucht.
- Im Pause-Menü schaltet „Grafik“ zwischen Automatisch, Hoch und Niedrig. Die
  Wahl wird gemerkt (`saga-grafik`).
- Geräte ohne Fließkomma-Bildspeicher bekommen 8 Bit statt eines schwarzen
  Bilds.

### Anvisieren

**Vorher:** Schläge drehten nur ein wenig zum nächsten Gegner, die Kamera
blieb frei.

**Jetzt:** Taste **T** oder **Tab** am Laptop, am Handy der Knopf **„Ziel“**.
- Fixiert wird der nächste Gegner vor der Kamera.
- Die Kamera dreht sich zu ihm, ein goldener Pfeil leuchtet über ihm.
- Schläge, schwere Schläge, die Wurfaxt und der Block richten sich auf ihn.
- Fällt er, springt die Sperre zum nächsten nahen Gegner. Noch einmal drücken
  löst sie.
- Ab Kapitel 2 gibt es beim ersten Kampf einen Tipp.

### Faire Bosse

**Vorher** („Offen“): Hrafn und der Frostriese waren ohne Ausweichen nicht zu
schaffen. Hrafn schlug drei Mal kurz hintereinander zu, ohne Pause.

**Jetzt** (`js/entities.js`):
- Bosse holen immer mindestens 0,55 Sekunden sichtbar aus. Auch beim normalen
  Schlag zeigt ein orangefarbener Kreis, wohin er geht.
- Nach jeder Kombo und nach großen Angriffen (Ansturm, Sprung, Wirbel,
  Stampfen) sind sie **„Erschöpft!“**. Sie schnaufen Atemwolken und nehmen
  30 % mehr Schaden. Das ist das Fenster zum Zuschlagen.
- Bei zwei Dritteln und einem Drittel ihrer Leben **taumeln** sie kurz.

**Geprüft** mit einer Test-Heldin, die stur zuschlägt (Spielerin auf 85 % des
Kapitels):

| Boss | Version 7 | Version 8 auf Normal |
|---|---|---|
| Ulfgar | verloren | gewonnen mit 35 % Leben |
| Hrafn | knapp gewonnen mit 3 % Leben | gewonnen mit 50 % Leben |
| Frostriese | gewonnen mit 37 % Leben | gewonnen mit 53 % Leben |

Auf Schwer verliert die sture Heldin gegen Hrafn; mit Ausweichen gewinnt sie.

### Schwierigkeit

**Neu:** Leicht, Normal oder Schwer. Wählbar im Figurenbauer und jederzeit im
Pause-Menü, mit sofortiger Wirkung (`DIFF` in `js/entities.js`).

| | Leicht | Normal | Schwer |
|---|---|---|---|
| Schaden an Amy | 55 % | 100 % | 150 % |
| Amys Schaden | 130 % | 100 % | 80 % |
| Ausholzeit der Gegner | 130 % | 100 % | 80 % |
| Gleichzeitige Angreifer | 1 | 2 | 3 |
| Verschnaufpausen der Bosse | länger | normal | kürzer |
| Essen, wenn ein Boss taumelt | beide Male | beim zweiten Mal | nie |

Der Spielstand hat das neue Feld `diff`. Alte Stände ohne das Feld gelten als
Normal.

**Geprüft:** `tests/spiel.test.mjs`. Alle vier Tests sind gegen Version 7 rot.
- „Grafik: Leuchten, Himmel mit Sonne, Wasser, Gras; die Stufe regelt sich …
  selbst herunter“
- „Anvisieren: T fixiert den nächsten Gegner …“
- „Schwierigkeit: im Figurenbauer und in der Pause wählbar …“
- „Faire Bosse: Hrafn holt sichtbar aus, verschnauft …“

## Seite und Code aus einer Fassung (Version 9, 31.12.2026)

> Claude, 31.12.2026: *„Saga löscht bei jedem eigenen Update die Offline-Kopien
> deiner anderen Apps auf demselben Handy. … Soll ich das in Saga auch
> beheben?“* – Tobi: *„Ja“*

**Vorher:** Der Service Worker warf beim Einrichten jeden Vorrat weg, der nicht
sein eigener war. Unter `finanzdienste.github.io` liegen aber auch die von
Workout, Boxenstopp, Freizeit, Tutto und den anderen. Nach dem ersten Öffnen der
Saga und nach jedem Update gingen sie ohne Netz nicht mehr auf, bis man sie
einmal mit Netz geöffnet hatte.

**Dabei gefunden:** Seite und Code holte er Datei für Datei „erst vom Netz“ und
legte jede gleich ab. Brach das Netz mitten in einem Update weg, lief die neue
Seite mit dem alten Code. Suchte der einen Knopf, den es nicht mehr gab, blieb
das Spiel stehen („Fehler beim Laden: Cannot set properties of null“) – auch
danach ohne Netz. Tobis andere Apps hatten dasselbe in schlimmer; dort ist es seit
dem 30.12. behoben (Tobi: *„Jo“*), hier jetzt genauso.

**Jetzt** (`sw.js`, ganz oben in `index.html`, `startWorker()` in `js/main.js`):
- **Der Worker räumt nur weg, was mit `saga-` beginnt.**
- **Seite und Code kommen aus dem Vorrat einer Fassung**, vom Netz nur, wenn der
  Vorrat weg ist. Das Spiel geht dadurch auch bei schlechtem Netz sofort auf.
- **Eingerichtet wird nur eine ganze Fassung** (`fuellen()`): erst alles holen,
  dann prüfen, dass Seite und Code zu `VERSION` gehören, dann ablegen. Fehlt
  etwas, bleibt die alte Fassung, bis es beim nächsten Öffnen klappt.
- **Eine neue Fassung kommt von selbst, aber nie mitten im Spiel.** Beim Öffnen
  sieht die Seite gleich nach. Ist die neue da, bevor das Spiel fertig geladen
  ist, lädt es einmal neu; sonst, sobald man im Titel ist und kein Fenster offen
  steht. Wer sofort weiterspielt, bekommt sie beim nächsten Öffnen oder wenn er
  zum Titel zurückgeht. Bleibt das Spiel am Handy tagelang offen, sieht es beim
  Zurückkommen nach, höchstens alle zehn Minuten.
- **Läuft eine Fassung gar nicht an**, lädt die Seite von selbst neu, sobald die
  nächste da ist.

Geräte mit Version 8 oder älter brauchen nichts: Ihr Worker holt Version 9 beim
nächsten Öffnen noch auf die alte Art, und der neue übernimmt. Bricht dabei das
Netz weg, passt trotzdem alles zusammen – die neue Seite kommt auch mit dem Code
von Version 8 zurecht.

Die Fassung steht damit an drei Stellen: `VERSION` in `sw.js`, `FASSUNG` in
`js/main.js` und oben in `index.html`. Passt eine nicht, richtet sich die neue
Fassung auf keinem Gerät ein.

**Geprüft:** `tests/update.test.mjs` spielt Updates mit echtem Worker durch.
- „Andere Apps unter derselben Adresse behalten ihren Vorrat …“ und „Bricht das
  Netz mitten in einem Update weg …“ – beide gegen Version 8 rot.
- „Neue Fassung: kommt beim Öffnen von selbst, nie gemischt, nie mitten im
  Spiel …“ – von einem Worker alter Bauart, auf die nächste Fassung, eine halbe
  Auslieferung, ein weggeräumter Vorrat, ohne Netz, Spielstand bleibt.
- „Eine Fassung, die nicht anläuft, wird von der nächsten von selbst abgelöst“.

**Die Tests selbst:** Jeder Test in `tests/spiel.test.mjs` bekommt jetzt einen
eigenen Browser. Bis dahin teilten sich alle einen. Lief ein Test in die Zeit,
malte seine Seite im Hintergrund weiter, und die nächsten wurden der Reihe nach
rot (so am 18.12. in der Prüfung auf GitHub: 14 von 18, ohne einen Fehler im
Spiel).

## Dateien

- `index.html` – ganz oben die Fassung, dann die Oberfläche (Titel, Figurenbauer, Vorspann, Installations-Pop-up, HUD, Dialoge, Menüs)
- `js/main.js` – Spielschleife, Kamera, Eingabe, Kapitel, Speichern, `FASSUNG`, neue Fassungen (`startWorker()`)
- `js/world.js` – Gelände (Höhenfunktion), Dorf, Lager, Insel, Bäume, Kollisionen, Orte `PL`
- `js/models.js` – Figuren mit Gelenken und Bewegungsabläufen (Mensch, Tiere, Huhn, Drache), Waffen, Schiff, Requisiten, `HERO_STAGE`
- `js/entities.js` – Heldin, Gegnertypen `ETYPES` mit KI, NPCs, Geschosse, Essen
- `js/quests.js` – alle Kapitel, Aufgaben und Dialoge, NPCs je Kapitel
- `js/sync.js` – Abgleich des Spielstands über Supabase (Code, Regel „Fortschritt gewinnt“)
- `js/intro.js` – Drachen-Vorspann: Kamerafahrt, Feuer, Zeitlupe, Standbild mit Untertitel
- `js/post.js` – Nachbearbeitung (Leuchten, Farbstimmung je Kapitel, Ferne unscharf) und Grafikstufen nach Bildrate
- `js/natur.js` – Himmel mit Sonne, weiche Wolken, Wasser mit Spiegelung und Ufer-Schaum, wogendes Gras, Bodenstruktur
- `supabase/saga_spielstaende.sql` – Abschrift von Tabelle und Funktionen auf dem Server
- `js/touch.js` – Handy-Steuerung (Stick, Wischen, Knöpfe) und Hinweise in Handy-Sprache
- `js/fx.js`, `js/audio.js` – Effekte (Funken, Schwungspuren, Trefferblitze, Druckwellen) und Klänge (alles erzeugt, keine Dateien)
- `sw.js` – Service Worker: Seite und Code aus dem Vorrat einer Fassung
- `vendor/` – Three.js 0.187.0 (MIT), `fonts/` – Cinzel und Alegreya Sans (OFL)

## Spielstand

`localStorage` unter `saga-schildmaid-v1`: Name, Aussehen, Kapitel, Aufgabe,
Ruhm, gefundene Runen, Statistik, Schwierigkeit (`diff`, seit Version 8). Gespeichert wird nach jeder Aufgabe, beim
Pausieren und alle 25 Sekunden. **Bei Änderungen muss ein alter Spielstand
weiter laden** – Felder nur ergänzen, Aufgaben-Reihenfolge in einem Kapitel nur
hinten erweitern, sonst springt Amy an die falsche Stelle.

> Tobi, 17.12.2026: *„Okay wenn ich jetzt den link an Amy schicke: können wir
> die app auf ihrem Handy immer weiter aktualisieren ohne dass ihr speicherstand
> verloren geht?“*

Ja: Updates lädt der Service Worker beim nächsten Öffnen mit Netz (seit
Version 9: im Hintergrund, siehe „Seite und Code aus einer Fassung“), der
Spielstand liegt getrennt davon und bleibt. Verloren geht er nur, wenn Amy die
Websitedaten löscht, privat surft, einen anderen Browser nimmt oder – auf dem
iPhone – die Seite 7 Tage nicht öffnet, ohne dass sie auf dem Home-Bildschirm
liegt. **Darum:** Link öffnen, „Zum Home-Bildschirm“. Seit Version 3 bittet das
Spiel beim Start einer Saga zusätzlich um dauerhaften Speicher
(`navigator.storage.persist()` in `askPersist`, `js/main.js`). Seit Version 5
liegt eine Kopie außerdem in Tobis Supabase (siehe „Ein Spielstand auf allen
Geräten“); geht der Speicher im Browser verloren, holt der Code die Saga zurück.

## Ändern und ausliefern

1. Ändern, dann `FASSUNG` in `js/main.js`, `VERSION` in `sw.js` und die Fassung
   oben in `index.html` zusammen hochzählen (1 ↔ s1, 2 ↔ s2, …). Neue Dateien in
   `SHELL` eintragen.
2. `npm test` (Playwright; lokal mit `CHROME=/usr/bin/google-chrome npm test`).
   Geprüft werden die drei Fassungen, das Spiel (starten, erste Aufgabe, neu
   laden, ohne Netz …) und Updates auf Geräten, die schon eine Fassung haben.
3. Push auf `main` → GitHub Pages. Live prüfen: `sw.js` von der Adresse laden
   und `VERSION` vergleichen – und einmal mit einem Browser nachsehen, der die
   vorige Fassung schon hat; ein frischer merkt Fehler beim Update nicht.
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
| 4 | Hühner-Fix, Installations-Pop-up, Figurenbauer mit sichtbarer Figur, Amys Aussehen (Tobis Rückmeldungen vom 17.12., vorgezogen) | erledigt |
| 5 | Ein Spielstand auf Handy, iPad und Laptop, abgeglichen über Tobis Supabase (Tobis Wunsch vom 17.12., vorgezogen) | erledigt |
| 6 | Vorspann: erwachsene Amy gegen einen Drachen, Kamerafahrt, Standbild mit Untertitel, dann beginnt sie als Kind (Tobis Wunsch vom 17.12., vorgezogen) | erledigt |
| 7 | Tobi sieht in seiner Übersicht „Meine Apps“, ob und wie weit gespielt wird (Wunsch vom 18.12., in einer anderen Sitzung gebaut) | erledigt |
| 8 | **Grafik-Sprung** (Licht wie im Film: Leuchten, weiche Schatten, Farbstimmung, Unschärfe in der Ferne; echter Himmel, wogendes Gras, Wasser mit Spiegelung; auf schwachen Handys von selbst einfacher) **+** Anvisieren, faire Bosse mit Phasen, Schwierigkeitsgrade | erledigt |
| 9 | Seite und Code immer aus derselben Fassung, die Offline-Kopien von Tobis anderen Apps bleiben (Wunsch vom 31.12., vorgezogen) | erledigt |
| 10 | **Echte Figuren statt Klötzchen** (glatte Körper mit Skelett, Gesichter mit Ausdruck, Kleidung schwingt mit) **+** drei Spielstände | offen |
| 11 | **Kampf mit Kontern** (anvisieren, im richtigen Moment kontern, ausweichen, Gegner aus mehreren Richtungen, Finisher mit Kamerafahrt) **+** flüssig am Handy (Zielhilfe, größere Knöpfe, Vibration) | offen |
| 12 | **Parkour und Klettern** (Häuser und Felsen hoch, über Dächer rennen, Aussichtspunkte mit Rundblick, Sprung in den Heuhaufen), Springen | offen |
| 13 | Musik (erzeugt, offline), Karte und Kompass, weitere Zwischensequenzen (Kapitel, Bosse, Ende) | offen |
| 14 | Ausrüstung + Inventar (sichtbar, Truhen, Schmied), Outfits wechseln, Kleidung als Gegenstände, Fähigkeiten-Baum | offen |
| 15 | Mehr Gegnerarten (Bogenschützen, Schildträger, Leitwolf, Draugar-Magier) | offen |
| 16 | Gefährten und Story (Wolf, Rivale, Erzählerin, Ende, Liebesgeschichte mit „Tobi“), Nebenaufgaben + Reiten | offen |

### Richtung „großes Spiel“ (18.12.2026)

> Tobi, 18.12.2026: *„also ich hab online schon leute gesehen die mit KI Spiele
> auf assasins creed niveau programmiert haben“* – gewählt: **alle vier**
> (Grafik-Sprung, Echte Figuren statt Klötzchen, Parkour und Klettern, Kampf
> mit Kontern). Zur Frage, ob das vor den bisherigen Plan (faire Bosse,
> Schwierigkeit, Spielstände) soll: *„Lass doch beides gleichzeitig machen
> oder nicht?“*

**Vorher** war der Plan: erst Bosse und Schwierigkeit, Grafik erst in Version 9.
(Version 7 hat inzwischen eine andere Sitzung belegt, darum beginnt der neue
Plan mit Version 8. Version 9 ist seit dem 31.12. der Umbau der Updates; alles
danach ist um eins nach hinten gerückt.)

**Jetzt:** Jede Version ab 8 bringt ein Stück „großes Spiel“ **und** ein Stück
vom bisherigen Plan zusammen (Tabelle oben). So wird beides gleichzeitig fertig,
und Amy hat nach jeder Version ein spielbares Spiel.

**Was dazu gesagt wurde:** Solche Videos entstehen meist in großen
Spiele-Engines (z. B. Unreal) mit gekauften Profi-Modellen und aufgenommenen
Bewegungen; oft sind es kurze Demos, keine fertigen Spiele, und sie laufen
nicht im Handy-Browser. Diese Saga läuft im Browser, auch auf Amys Handy und
offline, alles wird im Code erzeugt. Ubisoft-Grafik schafft ein Handy-Browser
nicht, deutlich näher heran geht es aber.

**Für Version 10 (Hinweise für die nächste Sitzung):** Version 8 ist erledigt
(Abschnitt oben). Die Nachbearbeitung ist dabei selbst geschrieben worden
(`js/post.js`), nicht aus den Zusatzteilen von Three.js.
- Echte Figuren: Die Figuren in `js/models.js` sind Gelenk-Gruppen aus
  Quadern (`Humanoid`). Glatte Körper gehen mit abgerundeten Teilen
  (`CapsuleGeometry`, mehr Segmente) an denselben Gelenken, so bleiben die
  Bewegungsabläufe `ACT` und die Tests gültig. Gesichter brauchen Augenlider
  und Mund als eigene Teile.
- Drei Spielstände: Der Speicherschlüssel `saga-schildmaid-v1` bleibt Platz 1,
  damit alte Stände weiterladen. Platz 2 und 3 bekommen neue Schlüssel. Jeder
  Platz braucht einen eigenen Abgleich-Code (`js/sync.js`).

## Offen (Stand 18.12.2026)

Bekannt:

- Noch nie auf einem echten Handy oder Laptop gespielt, nur im Test-Browser
  ohne Grafikkarte. Bildrate auf echten Geräten unbekannt.
- Balancing nur mit einer Test-Heldin geprüft (stur zuschlagend oder mit
  Ausweichen, Werte im Abschnitt Version 8), nicht mit Amy.
- Die Grafik von Version 8 ist nur im Test-Browser ohne Grafikkarte
  angesehen. Ob die Stufen auf Amys Handy richtig greifen, ist unbekannt.
- Keine Musikdateien, Klänge sind erzeugt; Musik steht im Fahrplan (Version 13).
- Die Bewegungen der Figuren (Version 3) sind nur auf Standbildern und im
  Test-Browser angesehen, nicht im flüssigen Spiel auf einem Gerät.
- Die Installationsschritte (Version 4) sind nach den Menüs der Browser
  geschrieben, aber auf keinem echten iPhone oder Android-Handy durchgetippt.
- Der Abgleich (Version 5) ist nur gegen nachgebaute Funktionen im Test und
  einmal mit `curl` gegen den echten Server geprüft, nicht zwischen zwei echten
  Geräten. Zusammenführen gibt es nicht: Spielt Amy auf zwei Geräten
  gleichzeitig ohne Netz, gilt am Ende der Stand mit mehr Fortschritt.
- Der Vorspann (Version 6) ist nur in Einzelbildern im Test-Browser
  angesehen; wie flüssig er auf Amys Handy läuft, ist unbekannt.
- Updates (Version 9) sind nur im Test-Browser geprüft, nicht auf einem echten
  Handy.
- Kein Springen, Klettern, Reiten; keine Karte, kein Inventar.

## Versionen

- **1** (17.12.2026): erste Fassung, alle fünf Kapitel, installierbar und offline (nur als Artefakt ausgeliefert).
- **2** (17.12.2026): Handy-Steuerung; erste Fassung in diesem Repo.
- **3** (17.12.2026): Figuren mit Gelenken und echten Bewegungen, Wucht im Kampf, Bitte um dauerhaften Speicher.
- **4** (17.12.2026): Hühnerjagd repariert, Installations-Pop-up, Figurenbauer mit sichtbarer Figur, Amys Aussehen als Voreinstellung.
- **5** (17.12.2026): ein Spielstand auf allen Geräten (Supabase), Rückfrage vor neuer Saga, Maus wird in der Pause freigegeben.
- **6** (17.12.2026): Drachen-Vorspann mit Kamerafahrt, Feueratem, Zeitlupe und Standbild mit Untertitel; danach beginnt die Saga als Kind.
- **7** (18.12.2026): Im Fenster „Auf allen Geräten spielen“ steht, dass Tobi in seiner Übersicht sieht, wann und wie weit gespielt wird.
- **8** (18.12.2026): Grafik-Sprung (Leuchten, Farbstimmung, Himmel mit Sonne, weiche Wolken, Wasser mit Schaum, wogendes Gras, weiche Schatten, Grafikstufen nach Bildrate), Anvisieren, faire Bosse, Schwierigkeit Leicht/Normal/Schwer.
- **9** (31.12.2026): Seite und Code immer aus derselben Fassung, Updates nie mitten im Spiel, die Offline-Kopien von Tobis anderen Apps bleiben.
