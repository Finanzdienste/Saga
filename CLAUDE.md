# Hinweise für Claude

Antworte auf Deutsch, kurz und direkt. Tobi schreibt meist vom Handy.

## Modell und Aufwand
Was gerade läuft, zeigt `get_session` (`model`, `effort_level`, `context_usage`).
- **Nur melden, wenn etwas zu ändern ist** (Tobi, 26.11.2026: „Dass Opus okay
  ist brauch ich nicht zu wissen, ich brauch nur zu wissen wenn was geändert
  werden muss“). Dann am Ende ein Satz mit Grund und genauem Befehl.
- **Neuer Chat** von selbst in einem Satz vorschlagen, wenn mehr als etwa 80 %
  von `context_usage.max_tokens` belegt sind; vorher Offenes ins README.
- **Mehr** (vorschlagen, auf Antwort warten): `/model fable` mit `/effort high`,
  wenn eine Ursache nach dem ersten Durchgang unklar bleibt oder ein Fehler
  nach einer Korrektur wiederkommt.

## Offline zuerst
Tobi, 22.11.2026: „Generell sollen all meine Apps auch so weit wie möglich
offline funktionieren.“ Alles, was das Spiel lädt, liegt im Repo und im Vorrat
von `sw.js` – keine Bibliotheken, Schriften oder Bilder von fremden Servern.

## Das Repository
- **Saga der Schildmaid**: 3D-Wikinger-Spiel für Amy, live unter
  https://finanzdienste.github.io/Saga/ (GitHub Pages von `main`).
- **`README.md` ist das Gedächtnis**: jede Entscheidung mit Tobis Zitat, was
  vorher war, was jetzt gilt, warum, und wo es geprüft wird.

## Regeln
- Jede Rückmeldung wird eine Änderung am Spiel, nicht bloß eine Erklärung.
- Nach jeder Änderung `FASSUNG` in `js/main.js`, `VERSION` in `sw.js` und die
  Fassung oben in `index.html` zusammen hochzählen; neue Dateien in `SHELL`.
  `tests/spiel.test.mjs` prüft das. Passt eine nicht, richtet sich das Update auf
  keinem Gerät ein (README „Seite und Code aus einer Fassung“).
- Der Service Worker räumt nur Vorräte weg, die mit `saga-` beginnen: Unter
  derselben Adresse liegen die von Tobis anderen Apps. Neu geladen wird nur beim
  Laden oder im Titel, nie mitten im Spiel. Wer an `sw.js`, am Kopf von
  `index.html` oder am Start etwas ändert, lässt `tests/update.test.mjs` laufen.
- Alte Spielstände (`saga-schildmaid-v1`) müssen weiter laden.
- Test erweitern, der gegen die alte Fassung rot ist; `npm test` muss grün sein.
- Ausgeliefert wird von `main`. Push, dann live prüfen: `sw.js` von der Adresse
  laden und `VERSION` vergleichen, dazu mit einem Browser nachsehen, der die
  vorige Fassung schon hat – ein frischer merkt Fehler beim Update nicht.
