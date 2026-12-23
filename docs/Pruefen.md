# Aurora prüfen

Führe die Tests aus dem Projektverzeichnis aus. Die Browserläufe verwenden getrennte temporäre Profile. Für Nachweise schreibt jeder Lauf in den Pfad aus `PROOF` oder standardmäßig nach `test-results/`.

```sh
npm ci
npx playwright install chromium webkit
npm run build
npm run catalog
npm test
npm run test:ui
npm run test:webmcp
npm run test:apps
npm run test:pages
npm run test:repos
npm run test:integration
```

## Welchen Befund liefert welcher Lauf?

| Programm | Prüft |
| --- | --- |
| `core.test.mjs` und `server.mjs` | Programm-IDs, Katalog.md, Dateiregeln, Konflikte, alte Sicherungen, Archive, Geometrie, Rechner, Ausgabegrenzen, Auslieferung der freigegebenen Dateien |
| `sources.test.mjs` | Einhängen von Repositories mit nachgebildeten Antworten: eigene Server, Tippfehler, unvollständige und übergroße Listen, doppelte Quellen und Adressen aus der Adresszeile |
| `browser.mjs` und `controls.mjs` | Ziehen und Vergrößern, Andocken, Übersicht, Schreibtischwechsel und Wiederöffnung. Tastatur, Dock, Terminal, Textvergleich, Spaltenansicht und Browserprüfung. Repositories einhängen, aushängen und zurücknehmen, auch in zwei Tabs. |
| `layout.mjs` und `touch.mjs` | Fenstergeometrie, Überlagerungen, sichtbare Ziele und Touchbedienung bei verschiedenen Breiten, auf Telefonbreite samt Home-Bildschirm. Querformat und dunkles Erscheinungsbild sind enthalten. In Chromium prüft `touch.mjs` auch, dass ein Menü nach langem Drücken offen bleibt, wenn der Browser es wie unter Windows erst beim Loslassen meldet. |
| `snapping.mjs` | Jede Aufteilung per Taste, Ziehen und Auswahl auf einem quer und einem hochkant stehenden Bildschirm. Drei Fenster nebeneinander, Wiederöffnung und Verkleinern des Browserfensters. Tasten in einem Textfeld lassen den Cursor stehen. |
| `monitors.mjs` | Drei Tabs mit eigener Nummer, eigenem Bild und eigener Sitzung. Verschieben mit frischem Text, Textvergleich und Werkbank, Rückfrage bei Web-Apps und Terminal, Zurückholen, Ziehen und Klicken auf den kleinen Bildschirmen im Panel, stummer Tab und ungültige Nachrichten. Import einer Sicherung, während ein zweiter Tab offen ist. Das Ziehen zwischen Tabs läuft nur in Chromium, mit nachgestellter Lage der Fenster. |
| `screens.mjs` | Neuen Monitor finden, Ziehen auf den kleinen Bildschirmen mit Größe und Landepunkt, Fenster verlässt den Tab mitten im Ziehen, geschlossener oder veralteter Zieltab, Verlauf des Rechners, eigenes Bild in der Verkleinerung |
| `phone.mjs` | iPhone-Ansicht: offene Apps nach dem Drehen und Schließen, letzte Sitzung, Kontrast der Statusleiste je Hintergrund, Querformat, Fenstergröße nach dem Wechsel zum Schreibtisch, langes Drücken, Tasten und Größe der Ziele. Das lange Drücken ist mit nachgebildeten Zeigerereignissen geprüft und ersetzt keinen Versuch auf einem iPhone. |
| `columns.mjs` | Spaltenansicht: Ort, Auswahl und Fokus nach dem Umbenennen und Löschen, Ziehen in Ordner und Spalten, Ablegen von außen, umbenanntes Dokument mit offenem Fenster |
| `upgrade.mjs` | Alte Sitzung mit einer Projektseite, ein noch offener Tab mit Fassung 1.1.1 und eine Repositoryliste, die nicht in den Speicher passt |
| `web.mjs` | Browser mit nachgebildeten Seiten: Adresse und Suche, getrennte Herkunft, Weiterleitung auf Aurora, gesperrte Seiten, Tabs, Favoriten, Verlauf und Sitzung. Zugangsdaten in der Eingabe, YouTube-Player, eigene Projekte, halbes Fenster und Fokus nach dem Schließen eines Tabs. |
| `storage.mjs` und `notification.mjs` | Downloads, Binärdaten, Zeilenenden, ZIP-Inhalt, Sicherung und Wiederöffnung. Zwei Tabs mit konkurrierenden Fassungen und ein eigener Exporttest mit unterdrückten Hintergrundmeldungen. |
| `sealed.mjs` | Verschlüsselte Sicherungen mit Kennwort und Schlüsselpaar. Die Bibliothek age entschlüsselt die Dateien direkt, an Auroras Code vorbei. Falsches Kennwort, fremder Schlüssel, beschädigte Datei und Abbruch während der Rechnung ändern nichts. Ein nachgebildeter Ordner prüft die regelmäßigen Kopien. |
| `resilience.mjs` | Simulierter Absturz eines Chromium-Tabs nach bestätigt gespeichertem Stand, Offline-Neustart, Wiederöffnung in beiden Browsern und ein Profil ohne IndexedDB |
| `programs.mjs` | Werkbank, App-Import, Datenordner, Sicherung mit und ohne Programmcode, Wiederherstellung in frischem Profil und BrowserOS-Vorlage |
| `accessibility.mjs` | Ausgewählte axe-core-Regeln der Stufen A und AA in hellen und dunklen Aurora-Ansichten. Eingebettete Apps sind ausgenommen. Manuelle Prüfpunkte bleiben getrennt. |
| `webmcp.mjs` | Experimentelle Chromium-Schnittstelle mit echter Werkzeugabfrage, Suche, Ablehnen, Bestätigen und beobachteter Wirkung |
| `catalog.mjs` | Start über die sichtbaren Kacheln, Zieladresse, lesbarer Inhalt, Fehler und geladene Ressourcen. `--pages` öffnet stattdessen die Webseiten der Projekte unter GitHub über ihr Menü. |
| `repos.mjs` | Vergleicht den Katalog mit den eigenen öffentlichen Repositories auf GitHub. Forks und leere Repositories bleiben draußen. Fehlende, umbenannte und nicht mehr öffentliche Projekte führen zu einem Fehler. |
| `integration.mjs` und `workspace.mjs` | Reales QR Studio, PNG-Download, Einstellungen, App-Gruppe, Fensterwechsel und Erhalt des Inhalts bei einem Wechsel der Bildschirmgröße |
| `handoff.mjs` | Übergabe einer Kopie einschließlich Abbruch. Bei abweichender Herkunft wird der manuelle Weg geprüft. Bei gemeinsamer Herkunft werden die Auswirkungen in vier Apps geprüft. |

Die Katalog- und Integrationsläufe können die öffentlichen Projektadressen laden. Ein erfolgreicher Katalogstart belegt den Einstieg und keine Vollprüfung jeder Funktion eines separaten Projekts. Konten, Kamera, Mikrofon, entfernte Rechner und kostenpflichtige Dienste gehören nicht zu den Tests.

## Weitere Aufrufe

```sh
# Gegen die tatsächlich ausgelieferte Seite, einschließlich direkter Übergaben
TARGET=https://godmodeai2025.github.io/aurora-desktop/ npm run test:integration

# Katalog der bereits entpackten lokalen Ausgabe, fremde Anfragen blockieren
EDITION=../Aurora-lokal NO_EXTERNAL=1 npm run test:apps
FILE=1 EDITION=../Aurora-lokal NO_EXTERNAL=1 npm run test:apps

# Jede freigegebene lokale Datei mit den Bytes auf dem Datenträger vergleichen
EDITION=../Aurora-lokal node tests/server.mjs
```

`ENGINES=chromium` oder `ENGINES=webkit` wählt eine einzelne Engine. Für installiertes Chrome kann `ENGINES=chrome` mit dem Pfad zur ausführbaren Datei in `CHROME` verwendet werden. Die WebMCP-Prüfung aktiviert experimentelle Browserfunktionen. Der normale Schreibtisch setzt deren Verfügbarkeit nicht voraus.

Zur manuellen Prüfung empfiehlt sich das Öffnen des Schreibtischs auf dem Zielgerät, anschließend **Hilfe → Browser testen**. Probiere einen eigenen Dokumentexport und eine Wiederherstellung in einem frischen Profil. Bei Medienprogrammen sollten die Freigabedialoge und ein Probeexport auf dem tatsächlichen Gerät folgen.
