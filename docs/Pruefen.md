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
npm run test:integration
```

## Welchen Befund liefert welcher Lauf?

| Programm | Prüft |
| --- | --- |
| `core.test.mjs` und `server.mjs` | Programm-IDs, Dateiregeln, Konflikte, alte Sicherungen, Archive, Geometrie, Rechner, Ausgabegrenzen, Auslieferung der freigegebenen Dateien |
| `browser.mjs` und `controls.mjs` | Ziehen und Vergrößern, Andocken, Übersicht, Schreibtischwechsel und Wiederöffnung. Tastatur, Dock, Terminal, Textvergleich und Browserprüfung. |
| `layout.mjs` und `touch.mjs` | Fenstergeometrie, Überlagerungen, sichtbare Ziele und Touchbedienung bei verschiedenen Breiten. Querformat und dunkles Erscheinungsbild sind enthalten. |
| `storage.mjs` und `notification.mjs` | Downloads, Binärdaten, Zeilenenden, ZIP-Inhalt, Sicherung und Wiederöffnung. Zwei Tabs mit konkurrierenden Fassungen und ein eigener Exporttest mit unterdrückten Hintergrundmeldungen. |
| `resilience.mjs` | Simulierter Absturz eines Chromium-Tabs nach bestätigt gespeichertem Stand, Offline-Neustart, Wiederöffnung in beiden Browsern und ein Profil ohne IndexedDB |
| `programs.mjs` | Werkbank, App-Import, Datenordner, Sicherung mit und ohne Programmcode, Wiederherstellung in frischem Profil und BrowserOS-Vorlage |
| `accessibility.mjs` | Ausgewählte axe-core-Regeln der Stufen A und AA in hellen und dunklen Aurora-Ansichten. Eingebettete Apps sind ausgenommen. Manuelle Prüfpunkte bleiben getrennt. |
| `webmcp.mjs` | Experimentelle Chromium-Schnittstelle mit echter Werkzeugabfrage, Suche, Ablehnen, Bestätigen und beobachteter Wirkung |
| `catalog.mjs` | Start über die sichtbaren Kacheln, Zieladresse, lesbarer Inhalt, Fehler und geladene Ressourcen. `--pages` schaltet auf die getrennten Projektseiten. |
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
