# Poker – Jacks or Better

**Poker** enthält zwei Spiele: Videopoker (Variante „Jacks or Better“, Paytable 9/6) und **Casino Hold'em**, als Progressive Web App im Stil der 80er.
Reines HTML, CSS und JavaScript, ohne Frameworks, ohne Build-Schritt, ohne externe Ressourcen.
Nach der Installation läuft das Spiel komplett offline. Zwei umschaltbare Designs:
**Synthwave** und **8-bit Seasons** (Hintergrund wechselt mit der Jahreszeit).

## Dateien

| Datei | Inhalt |
|---|---|
| `index.html` | Startseite und Oberfläche |
| `css/style.css` | Layout und die zwei Designs (CSS-Variablen) |
| `js/poker.js` | Deck, Mischen (Fisher-Yates + `crypto.getRandomValues`), Handauswertung, Paytable |
| `js/game.js` | Spielablauf und Zustand Videopoker, Jahreszeiten (ohne DOM, testbar) |
| `js/holdem.js` | Casino Hold'em: beste 5 aus 7, Dealer-Qualifikation, Auszahlung, Spielablauf (ohne DOM, testbar) |
| `js/app.js` | Darstellung, Eingaben, Speichern in `localStorage`, Service-Worker-Registrierung |
| `sw.js` | Service Worker (Cache-First, Versionsnummer im Cache-Namen) |
| `manifest.json` | Web-App-Manifest |
| `img/seasons/` | Hintergründe für 8-bit Seasons: `.webp` (720 px breit, werden geladen und offline gespeichert) und die `.png`-Originale (werden nicht geladen) |
| `icons/` | App-Icons 192×192 und 512×512, dazu `icon-maskable-*` (für Launcher, die zuschneiden) und das Original `icon-source.webp` |
| `tests/` | Tests für Handauswertung und Spielablauf |

## Auf GitHub Pages bringen (nur im Browser, ohne Git)

Eine Installation von Git oder Node ist nicht nötig, alles geht über die GitHub-Webseite.

1. Bei github.com anmelden (kostenloses Konto genügt).
2. Oben rechts **+ → New repository**. Name z. B. `videopoker`, Sichtbarkeit **Public**
   (GitHub Pages ist im kostenlosen Konto nur für öffentliche Repositories verfügbar),
   Haken bei „Add a README file“ setzen, **Create repository**.
3. Im neuen Repository **Add file → Upload files**. Den **Inhalt** des Projektordners
   (also `index.html`, `manifest.json`, `sw.js`, `README.md` und die Ordner `css`, `js`, `icons`)
   in das Fenster ziehen. `index.html` muss danach direkt im Hauptordner liegen, nicht in einem Unterordner.
   `tests` ist für das Spiel nicht nötig, schadet aber auch nicht.
4. Unten **Commit changes** klicken.
5. **Settings → Pages**: unter „Build and deployment → Source“ **Deploy from a branch** wählen,
   Branch `main` und Ordner `/ (root)`, **Save**.
6. Nach ein bis zwei Minuten ist die App erreichbar unter
   `https://<benutzername>.github.io/videopoker/`. Die Adresse steht auch oben auf der Pages-Seite.

Alle Pfade sind relativ (`start_url` und `scope` sind `./`), deshalb funktioniert die App in diesem Unterpfad.

**Privatsphäre:** Das Repository ist öffentlich, d. h. wer die Adresse kennt, kann das Spiel öffnen
und den Code sehen. Persönliche Daten enthält es nicht. Spielstände liegen nur auf deinem Handy.
Suchmaschinen werden per `noindex` gebeten, die Seite nicht aufzunehmen.

## Installation auf Android (Chrome)

1. Die GitHub-Pages-Adresse in Chrome öffnen.
2. Einmal kurz warten, bis die Seite vollständig geladen ist (dabei werden alle Dateien für den Offline-Betrieb gespeichert).
3. Menü **⋮ → „App installieren“** (bei manchen Versionen „Zum Startbildschirm hinzufügen“).
4. Die App startet danach vom Startbildschirm im Vollbild und funktioniert ohne Internet.

Im Menü der App steht die installierte Version, z. B. „Version: 2.0 · offline bereit“.

Der App-Name auf dem Startbildschirm heißt jetzt **Poker**. Bei bereits installierten Apps übernimmt Android
den neuen Namen erst, wenn Chrome das Manifest neu einliest (kann einige Tage dauern). Sofort geht es mit
App deinstallieren und neu installieren. Dabei kann je nach Android-/Chrome-Version der Spielstand verloren gehen.

## Updates ausliefern

Der Service Worker liefert alle Dateien aus dem Cache. Damit Änderungen auf dem Handy ankommen:

1. In `sw.js` die Versionsnummer erhöhen. Schema **Hauptversion.Unterversion**:
   kleine Änderungen und Korrekturen `'2.0'` → `'2.1'` → `'2.2'`, größere Neuerungen `'2.x'` → `'3.0'`.
   Das geht direkt auf GitHub: `sw.js` öffnen, Stift-Symbol (Edit), Zahl ändern, **Commit changes**.
2. Geänderte Dateien über **Add file → Upload files** erneut hochladen (gleichnamige Dateien werden ersetzt).
3. Beim nächsten Start der App mit Internetverbindung lädt Chrome den neuen Service Worker,
   speichert alle Dateien neu und löscht den alten Cache. Die App lädt sich dabei einmal neu,
   der Spielstand bleibt erhalten. Notfalls die App einmal ganz schließen und neu öffnen.

Ohne Erhöhung der Versionsnummer bleiben die alten Dateien im Cache.
Neue Dateien müssen zusätzlich in die Liste `ASSETS` in `sw.js`. Achtung: Fehlt eine dort eingetragene Datei,
schlägt die ganze Offline-Speicherung fehl.

Der interne Cache-Name (`videopoker-<Version>`) und die Speicher-Schlüssel (`videopoker.state`) heißen absichtlich
weiter „videopoker“: So bleiben Spielstände erhalten und alte Caches werden gefunden und gelöscht.

## Design „8-bit Seasons“

Pixel-Look mit wechselndem Hintergrund. Maßgeblich ist das **lokale Datum des Handys** (Systemzeit),
geprüft beim Start und jedes Mal, wenn die App wieder in den Vordergrund kommt. Alle Grenzen gelten für den ganzen Tag:

| Jahreszeit | Zeitraum | Bild |
|---|---|---|
| Winter | 27.12. – 14.03. | `img/seasons/winter.webp` |
| Frühling | 15.03. – 31.05. (ohne Ostern) | `img/seasons/fruehling.webp` |
| Ostern | Palmsonntag – Ostermontag (jedes Jahr berechnet) | `img/seasons/ostern.webp` |
| Sommer | 01.06. – 31.08. | `img/seasons/sommer.webp` |
| Herbst | 01.09. – 30.11. (ohne Halloween) | `img/seasons/herbst.webp` |
| Halloween | 15.10. – 31.10. | `img/seasons/halloween.webp` |
| Weihnachten | 01.12. – 26.12. | `img/seasons/weihnachten.webp` |

Der 29.02. gehört zum Winter. Ostern liegt immer im Frühling (frühestens 15.03., spätestens 26.04.).
Fehlt ein Bild, zeigt die App eine einfarbige Fläche.

Anzeigen und Buttons sind halbtransparent (60 % Deckkraft, `--ui-a` in `css/style.css`), nur die Karten sind deckend.
Die Farben je Jahreszeit sind aus dem jeweiligen Bild abgeleitet (`[data-season="…"]` in `css/style.css`).

Neues Bild einsetzen: Original als PNG nach `img/seasons/` legen, auf 720 px Breite verkleinern und als
WebP (Qualität ca. 80) unter gleichem Namen speichern. Große Originale (mehrere MB) nicht direkt verwenden,
sonst dauert die Offline-Speicherung lange.

## Casino Hold'em

Umschalten im **Menü → Spielart**. Hold'em hat eigene Credits (Start 100) und einen eigenen Highscore.
Beim ersten Aufruf erklärt eine **Anleitung in 7 Schritten** das Spiel an einer Beispielrunde (Ante, Call oder Fold,
Aufdecken, Auszahlung mit Rechenbeispiel, Tipps). Später über **Menü → Anleitung** oder im Fenster **Regeln**
(Kurzfassung) über „Schritt-für-Schritt-Anleitung“.

- **Ante** 1–5 (Bet One / Max Bet). Du bekommst 2 Karten, der Dealer 2 verdeckte, dazu 3 offene Gemeinschaftskarten.
- **Call** (2 × Ante) oder **Fold** (Ante verloren). Nach Call kommen 2 weitere Gemeinschaftskarten, der Dealer deckt auf.
  Gewertet wird jeweils die beste Hand aus 5 von 7 Karten.
- Der Dealer qualifiziert sich ab **einem Paar Vieren**. Nicht qualifiziert: Ante zahlt laut Tabelle, Call kommt zurück.
  Qualifiziert und du gewinnst: Ante laut Tabelle, Call 1:1. Gleichstand: alles zurück. Sonst alles verloren.

| Hand des Spielers | Ante |
|---|---:|
| Royal Flush | 100:1 |
| Straight Flush | 20:1 |
| Four of a Kind | 10:1 |
| Full House | 3:1 |
| Flush | 2:1 |
| Straight oder weniger | 1:1 |

Nach der Runde sind die 5 Karten deiner besten Hand umrandet, die übrigen abgeblendet. Nach einem Fold
werden Dealer-Karten und restliche Gemeinschaftskarten trotzdem aufgedeckt (zum Nachvollziehen).

## Spielregeln

Beim ersten Start erklärt eine kurze **Anleitung** in 7 Schritten das Spiel (Einsatz, Deal, Hold, Draw, Gewinn, Tipps)
mit Beispielkarten. Sie lässt sich überspringen und jederzeit über **Menü → Anleitung** wieder aufrufen.

- 52 Karten, vor jeder Runde neu gemischt.
- **Bet One** erhöht den Einsatz um 1 (1 bis 5 Credits), **Max Bet** setzt 5 Credits und teilt sofort aus.
- **Deal** teilt 5 Karten aus. Karten antippen setzt bzw. löst **Hold**.
- **Draw** ersetzt alle nicht gehaltenen Karten, danach Auswertung und Auszahlung.

| Kombination | 1 | 2 | 3 | 4 | 5 |
|---|---:|---:|---:|---:|---:|
| Royal Flush | 250 | 500 | 750 | 1000 | 4000 |
| Straight Flush | 50 | 100 | 150 | 200 | 250 |
| Four of a Kind | 25 | 50 | 75 | 100 | 125 |
| Full House | 9 | 18 | 27 | 36 | 45 |
| Flush | 6 | 12 | 18 | 24 | 30 |
| Straight | 4 | 8 | 12 | 16 | 20 |
| Three of a Kind | 3 | 6 | 9 | 12 | 15 |
| Two Pair | 2 | 4 | 6 | 8 | 10 |
| Jacks or Better | 1 | 2 | 3 | 4 | 5 |

Das Ass zählt bei Straights hoch und niedrig (A-2-3-4-5 gilt, D-K-A-2-3 nicht).

Der Button **Paytable** öffnet jederzeit (auch mitten in einer Hand) die Übersicht aller Kombinationen:
Auszahlung für 1–5 Credits, kurze Erklärung und eine Beispielhand als Karten. Die Karten, die die Kombination
bilden, sind umrandet, die übrigen abgeblendet.

Start mit 100 Credits. Credits, Highscore, Design und eine laufende Hand werden nach jeder Aktion gespeichert.
Bei 0 Credits erscheint „Neues Spiel“ (wieder 100 Credits, der Highscore bleibt).

## Tests

Im Browser: lokalen Server starten (siehe unten) und `http://localhost:8080/tests/` öffnen.
Nach dem Hochladen gehen sie auch online unter `https://<benutzername>.github.io/videopoker/tests/`.
Wer Node installiert hat, kann sie auch mit `node tests/tests.js` ausführen.

Getestet werden alle Kombinationen und Grenzfälle (A-2-3-4-5, Royal Flush gegen Straight Flush,
Paar Zehnen gegen Paar Buben, D-K-A-2-3), die Auszahlungen inklusive 4000 für den Royal Flush bei 5 Credits,
das Mischen sowie der Spielablauf und das Speichern und Laden einer laufenden Hand.
Dazu die Umstellung gespeicherter alter Designs (C64 → Synthwave, Underground → 8-bit Seasons)
und alle Grenztage der Jahreszeiten (z. B. 14.03. Winter, 15.03. Frühling, 29.02. Winter),
Ostersonntage mehrerer Jahre sowie frühestes (2285) und spätestes (2038) Ostern.
Für Casino Hold'em: beste 5 aus 7 Karten inklusive Kicker, Dealer-Qualifikation, alle Auszahlungsfälle und der Spielablauf.

## Lokal testen

Die App braucht einen kleinen lokalen Webserver (direkt als Datei geöffnet funktioniert der Service Worker nicht).
Mit installiertem Python im Projektordner:

```
python -m http.server 8080
```

Danach `http://localhost:8080/` öffnen. Einfacher ohne Installation: nach dem Hochladen direkt auf GitHub Pages testen.

**Icon wechseln:** quadratisches Bild als `icons/icon-source.webp` ablegen und daraus erzeugen:
`icon-192.png` und `icon-512.png` (Bild unverändert skaliert) sowie `icon-maskable-192.png` und `icon-maskable-512.png`
(Bild auf 78 % verkleinert, mittig auf schwarzem Grund). Danach die Version in `sw.js` erhöhen.

Hinweis: Durch den Service Worker sieht man lokale Änderungen erst nach Versionserhöhung oder nach
„Website-Daten löschen“ bzw. in den Chrome-Entwicklertools unter Application → Service Workers → „Update on reload“.

## Bilder und Icon

Die Hintergrundbilder für 8-bit Seasons (`img/seasons/`) und das App-Icon (`icons/`) wurden **KI-generiert mit ChatGPT** (OpenAI).
Für die App wurden sie nur verkleinert bzw. zugeschnitten (WebP-Fassungen der Hintergründe, Icon in 192/512 Pixel und als „maskable“-Fassung).

## Annahmen

- **Casino Hold'em:** Eine Runde startet nur mit mindestens 3 × Ante Credits (Ante und möglicher Call), wie im Casino üblich.
  Reicht es für den gewählten Ante nicht, wird er beim Deal automatisch gesenkt. Unter 3 Credits ist das Spiel vorbei.
  Alle 9 Karten der Runde stehen schon beim Deal fest, ein Neuladen ändert nichts. Kein AA-Bonus.
  Hausvorteil: bei optimaler Strategie gut 2 % des Antes, wer immer callt, verliert im Schnitt etwa 7 % des Antes (Simulation).

- **Bet One** zählt 1 → 2 → … → 5 und springt danach wieder auf 1. Mehr Credits als vorhanden lassen sich nicht setzen.
- **Max Bet** setzt 5 Credits (bzw. alle restlichen Credits, wenn weniger als 5 übrig sind) und teilt sofort aus, wie an echten Automaten.
- Der Einsatz wird beim **Deal** abgezogen. Wird die App mitten in einer Hand geschlossen, geht es mit denselben Karten, Holds und demselben Restdeck weiter. Die nachgezogenen Karten stehen also schon beim Deal fest, ein Neuladen ändert nichts am Ergebnis.
- „Neues Spiel“ im Menü mitten in einer Hand verwirft die laufende Hand samt Einsatz.
- Der Highscore ist der höchste je erreichte Credit-Stand. Ein Neustart beginnt mit 100, der Highscore ist also mindestens 100.
- Die früheren Designs **C64** und **Underground** wurden entfernt. Wer Underground gespeichert hatte, bekommt beim nächsten Start **8-bit Seasons**, wer C64 hatte, **Synthwave** (Spielstand und laufende Hand bleiben erhalten).
- Kartenwerte auf Deutsch: B = Bube, D = Dame, K = König, A = Ass.
- Die Paytable steht dauerhaft kompakt auf dem Spielbildschirm (aktueller Einsatz als Spalte hervorgehoben, Gewinnzeile markiert). Der Button „Paytable“ blendet zusätzlich die Übersicht mit Erklärungen ein. Diese Übersicht darf auf kleinen Bildschirmen scrollen, der Spielbildschirm selbst nicht.
- Das Icon ist ein vorgegebenes Bild (`icons/icon-source.webp`: Asse, Chips, Synthwave-Sonne). Für Launcher, die Icons rund oder abgerundet zuschneiden, gibt es eine eigene „maskable“-Fassung: Bild auf 78 % verkleinert auf schwarzem Grund, damit Asse und Chips vollständig bleiben. Dabei fällt der äußere Neonrahmen weg.
- Ein neues Icon erscheint auf bereits installierten Apps erst, wenn Chrome das Manifest neu einliest (kann bis zu einigen Tagen dauern). Sofort geht es nur durch Neuinstallation.
- Kehrt die App mit einer neuen Service-Worker-Version zurück, lädt sie sich einmal automatisch neu. Das ist unkritisch, weil der Spielstand vorher gespeichert ist.
- Die Anleitung erscheint nur beim allerersten Start (gemerkt unter eigenem Schlüssel in `localStorage`). „Neues Spiel“ zeigt sie nicht erneut. Die Strategie-Tipps sind bewusst einfache Faustregeln, keine vollständige optimale Strategie.
- Das Querformat ist über das Manifest gesperrt (`orientation: portrait`). Im Browser-Tab (nicht installiert) lässt sich das nicht erzwingen.
