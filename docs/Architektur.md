# Aufbau und Import

Aurora trennt Programmkatalog, Fensterverwaltung, Datenspeicher und Werkzeuge. Die veröffentlichte Laufzeit ist eine einzelne HTML-Datei mit lokal gebündelten Bibliotheken, Symbolen und Hintergrund. Der Build benötigt Node.js. Die Webversion läuft ohne Anwendungsserver.

## Vom Start zur App

| Modul | Aufgabe |
| --- | --- |
| [main.js](../src/main.js) | Start, Voreinstellungen, Verknüpfungen und Auswahl der Anwendung |
| [catalog.js](../src/catalog.js) | Stabile IDs, Titel, Kategorien, Funktionsbedarf und feste Projektadressen |
| [windows.js](../src/core/windows.js) und [geometry.js](../src/core/geometry.js) | Reihenfolge, Fokus, Anordnung, Größen, Vorschau, Wechsel der Arbeitsbereiche und Sitzungen |
| [ui](../src/ui/) | Menüs, Dock, Symbole, Suche, Dialoge und Gestaltung |
| [volume.js](../src/core/volume.js) | Virtuelles Dateisystem mit IndexedDB, Versionsprüfung und Aktualisierung zwischen Tabs |
| [apps](../src/apps/) | Integrierte Werkzeuge, gesonderte Ausführung von HTML-Paketen und Übergabe an Web-Apps |
| [worker.js](../src/worker.js) | Offline-Start der öffentlichen Oberfläche innerhalb des eigenen Pfads |
| [build.mjs](../scripts/build.mjs) | Bündelung, Erzeugung der Symbole und Trennung der beiden Ausgaben |

App-IDs sind stabil. Der Link [#app=qr-studio](https://godmodeai2025.github.io/aurora-desktop/#app=qr-studio) öffnet beispielsweise den QR-Generator. Importierte Apps, direkte Pop-ups, Befehle und die Anlage eines neuen Textdokuments können über solche Links nicht automatisch gestartet werden.

Ein Fenster behält beim Minimieren und beim Schreibtischwechsel sein aktuelles Dokument. Die Übersicht verwendet die bestehenden Fenster. Beim Schließen werden die zum Fenster gehörenden Ereignisse, Kanäle und Timer freigegeben. Eine gespeicherte Anordnung beschreibt Programme, Positionen, Fensterzustände und bei Aurora-Dateien den Pfad. Nach einem Neustart öffnet der Benutzer die Sitzung ausdrücklich. Eine laufende Videokonferenz oder Aufnahme muss in der jeweiligen App verwaltet werden.

## Wie Dateien gespeichert werden

1. Änderungen werden im Tab geordnet ausgeführt. Eine IndexedDB-Transaktion vergleicht die Version des Datenbestands und schreibt die Änderungen einschließlich einer neuen Version. Bei Konkurrenz wird zuerst der inzwischen gespeicherte Stand eingelesen.
2. Andere Tabs erhalten eine Benachrichtigung. Zusätzlich liest Aurora beim Aktivieren und in sichtbaren Tabs regelmäßig die gespeicherte Version. Die Datensicherung prüft sie vor dem Export unabhängig von Benachrichtigungen.
3. Der Schreibraum vergleicht auch die Revision der Datei. Bei kollidierenden Entwürfen kann die zweite Fassung separat erhalten bleiben. Das Dokument führt bis zu 18 ältere Textstände. Die Wiederherstellung eines früheren Texts lässt sich über den Versionsverlauf kontrollieren.
4. Eine Datensicherung kann bis zu 25.000 Einträge, 120 zusätzlich installierte Apps und insgesamt 300 MiB umfassen. Das Limit gilt auch beim Einlesen. Der Import ergänzt den Bestand, benennt Kollisionen um und legt den gesicherten Papierkorb im Dokumentenbereich ab. App-Code und Einstellungen benötigen eine getrennte Auswahl.
5. Mit unterstützter Ordnerauswahl kann die Datensicherung bei Änderungen im Abstand von fünf Minuten weitere Kopien in einen freigegebenen Ordner schreiben. Das Sicherungsfenster muss dafür offen bleiben. Bewahre Sicherungen außerhalb des Browserprofils auf.

Die Datenbank schützt den abgeschlossenen Schreibvorgang. Ein abrupt geschlossener Tab kann die jüngsten, noch nicht gespeicherten Zeichen verlieren. Bei fehlender IndexedDB kann die laufende Sitzung Dateien als Download ausgeben. Die Größen- und Löschregeln des Browsers bleiben relevant. Siehe [MDN zu Speicher und Löschregeln](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

## Welche Programme wo laufen

- **Katalog**. Für feste Projektadressen verwendet Aurora [eingebettete Browserfenster](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe). Kamera, Mikrofon und Bildschirmfreigabe werden nach Programmeintrag eingeschränkt. Apps derselben Herkunft teilen technisch einen Vertrauensbereich. Ein eigener Tab erlaubt andere Fensterfunktionen und ändert die Herkunft einer Seite nicht.
- **Übergabe**. [handoff.js](../src/apps/handoff.js) prüft Ziel, Dateityp, aktuelle Fassung und Dokumentadresse. Nach Auswahl und Bestätigung wird eine einzige Kopie über den Importweg der Ziel-App übergeben. Schlägt die Prüfung fehl, bleibt das Original in Aurora.
- **Webfenster**. Manuell eingegebene Adressen laufen mit eingeschränkten Rechten. Webseiten mit eigenem Einbettungsschutz können den separaten Tab erfordern.
- **Eigene Apps**. [packages.js](../src/core/packages.js) prüft Dateinamen und bindet lokale Ressourcen ein. [install.js](../src/apps/install.js) lädt Code in ein Sandbox-Fenster ohne gemeinsame Herkunft. Beim [Nachrichtenaustausch](https://developer.mozilla.org/en-US/docs/Web/API/Window/postMessage) wird das sendende Fenster mit der erwarteten Instanz abgeglichen. Der Dateikanal hat einen eigenen Datenordner. Installiere nur vertrauenswürdigen Code.
- **Terminal**. Befehle, einfache Skripte und Umleitungen arbeiten mit der virtuellen Umgebung von Aurora. Befehle erhalten keinen allgemeinen Zugriff auf das Betriebssystem.

## Bestehende Projekte übernehmen

**Datensicherung → Importieren** liest die Formate `aurora-desktop`, `browseros-snapshot` und `browseros-blueprint` in Version 1. Das Modul [recovery.js](../src/core/recovery.js) ordnet Dokumente aus `/home/user` dem Ordner `/Dokumente/BrowserOS` zu und übernimmt Inhalte aus `/var/www` nach `/Dokumente/BrowserOS/Web`. Die Vorschau zeigt erkannte Einträge und übersprungene Inhalte. Unterstützte Apps erhalten beim Import neue IDs und getrennte Datenordner. Systemdateien, fremde App-Kataloge, ein WordPress-Backend, native Plug-ins und entfernte Anmeldesitzungen werden nicht aktiviert.

**App-Verwaltung** akzeptiert eine HTML-Datei, ein ZIP oder je nach Browser einen Ordner. Das Paket darf höchstens 500 Dateien und 20 MiB umfassen. Bevorzuge eine eigenständige UTF-8-Datei mit eingebetteten Ressourcen. Ein optionales Manifest namens `bos-app.json` benennt den Einstieg.

```json
{
  "name": "Merkzettel",
  "description": "Hält eine Idee im eigenen App-Ordner fest.",
  "entry": "index.html"
}
```

Einfache relative `src`-, `href`- und `poster`-Verweise werden auf eingebundene Paketressourcen umgeschrieben. Komplexe Modulbäume und dynamische Importe sollten vorher gebündelt werden. Skripte erhalten eine begrenzte `window.BOS`-Schnittstelle mit `ping`, `exists`, `stat`, `list`, `mkdir`, `readFile`, `writeFile` und `remove`. Der Pfad `/home/user` bezeichnet in dieser Schnittstelle ausschließlich den eigenen Datenordner. `openFile` und `saveFile` verwenden Freigabedialoge. Ein Ersatz für Web Storage in der Sandbox gilt nur bis zum Schließen. Dauerhafte Texte gehören in den eigenen Datenordner.

## Eine lokale Ausgabe erzeugen

Die öffentliche Ausgabe enthält den öffentlichen Katalog. Für lokale Kopien werden ein eigener Ordner und eine getrennte Konfigurationsdatei **außerhalb** des Repositorys benötigt. Beispiel aus dem Projektordner für eine bereits vorhandene lokale Kopie von QR Studio im Unterordner `qr-studio` des Ausgabeordners.

```json
{
  "paths": { "qr-studio": "./qr-studio/index.html" },
  "needsServer": [],
  "apps": []
}
```

Lege im Ausgabeordner zusätzlich eine `dateien.json` an. Sie enthält ein JSON-Array aller auszuliefernden relativen Pfade, in diesem Beispiel `["index.html","qr-studio/index.html"]`. Ergänze bei Bedarf alle abhängigen Ressourcen. Nimm keine persönlichen Unterlagen oder Zugangsdaten in diese Liste auf.

```sh
node scripts/build.mjs --local ../konfiguration.json ../Aurora-lokal
node ../Aurora-lokal/start.mjs
```

Der lokale Server bindet an `127.0.0.1` auf Port 4179. Er erlaubt ausschließlich GET und HEAD für die angegebene Dateiliste. Die lokale Ausgabe enthält keinen Service Worker. Ein direkter Doppelklick auf `index.html` unterstützt Programme mit Modulabhängigkeiten nur eingeschränkt. Die vorgefertigte persönliche Ausgabe bleibt getrennt vom öffentlichen Repository.
