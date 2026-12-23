# Aufbau und Import

Aurora trennt Programmkatalog, Fensterverwaltung, Datenspeicher und Werkzeuge. Die veröffentlichte Laufzeit ist eine einzelne HTML-Datei mit lokal gebündelten Bibliotheken, Symbolen und Hintergrund. Der Build benötigt Node.js. Die Webversion läuft ohne Anwendungsserver.

## Vom Start zur App

| Modul | Aufgabe |
| --- | --- |
| [main.js](../src/main.js) | Start, Voreinstellungen, Verknüpfungen und Auswahl der Anwendung |
| [catalog.js](../src/catalog.js) | Stabile IDs, Titel, Kategorien, Funktionsbedarf und feste Projektadressen |
| [windows.js](../src/core/windows.js) und [geometry.js](../src/core/geometry.js) | Reihenfolge, Fokus, Anordnung, Größen, Vorschau, Wechsel der Arbeitsbereiche und Sitzungen |
| [monitors.js](../src/core/monitors.js) und [screens.js](../src/ui/screens.js) | Nummer des Tabs, Nachrichten zwischen Tabs, Verschieben von Fenstern, Hintergrund je Monitor, verkleinerte Bildschirme zum Ablegen |
| [web.js](../src/core/web.js) und [browser.js](../src/apps/browser.js) | Adresse oder Suche erkennen, gesperrte Seiten, Tabs und Favoriten des Browsers |
| [sources.js](../src/core/sources.js) | Eingehängte Repositories: Adresse erkennen, Liste bei GitHub, GitLab, Gitea oder Forgejo abfragen, fremde Angaben prüfen |
| [ui](../src/ui/) | Menüs, Dock, Symbole, Suche, Dialoge und Gestaltung |
| [volume.js](../src/core/volume.js) | Virtuelles Dateisystem mit IndexedDB, Versionsprüfung und Aktualisierung zwischen Tabs |
| [sealed.js](../src/apps/sealed.js) und [umschlag.js](../src/core/umschlag.js) | Verschlüsselte Sicherungen: Dialoge, Schlüsselpaar und Dateiformat |
| [apps](../src/apps/) | Integrierte Werkzeuge, gesonderte Ausführung von HTML-Paketen und Übergabe an Web-Apps |
| [worker.js](../src/worker.js) | Offline-Start der öffentlichen Oberfläche innerhalb des eigenen Pfads |
| [build.mjs](../scripts/build.mjs) | Bündelung, Erzeugung der Symbole und Trennung der beiden Ausgaben |

App-IDs sind stabil. Der Link [#app=qr-studio](https://godmodeai2025.github.io/aurora-desktop/#app=qr-studio) öffnet beispielsweise den QR-Generator. Importierte Apps, direkte Pop-ups, Befehle und die Anlage eines neuen Textdokuments können über solche Links nicht automatisch gestartet werden.

Ein Fenster behält beim Minimieren und beim Schreibtischwechsel sein aktuelles Dokument. Die Übersicht verwendet die bestehenden Fenster. Beim Schließen werden die zum Fenster gehörenden Ereignisse, Kanäle und Timer freigegeben. Eine gespeicherte Anordnung beschreibt Programme, Positionen, Fensterzustände und bei Aurora-Dateien den Pfad. Nach einem Neustart öffnet der Benutzer die Sitzung ausdrücklich. Solange nur die Programmübersicht offen war, bleibt die vorige Sitzung gespeichert. Eine laufende Videokonferenz oder Aufnahme muss in der jeweiligen App verwaltet werden.

Bis 720 Pixel Breite oder 470 Pixel Höhe zeigt Aurora die iPhone-Ansicht. Es sind dieselben Fenster, [windows.js](../src/core/windows.js) setzt am Dokument nur die Klasse `phone` und ohne App im Vordergrund zusätzlich `home`. Der Home-Bildschirm entsteht aus Dock, Verknüpfungen und dem Ordner Schreibtisch. Wird das Browserfenster wieder breiter, stehen die Fenster an ihrem alten Platz. Am Telefon geöffnete bekommen die Größe, die sie am Schreibtisch hätten. Safari auf dem iPhone meldet langes Drücken nicht, [shell.js](../src/ui/shell.js) löst das Kontextmenü dort nach 650 Millisekunden selbst aus.

Die Spaltenansicht in [files.js](../src/apps/files.js) zeichnet jeden Ordner auf dem Weg zum geöffneten in eine eigene Spalte und liest dieselben Einträge wie die Liste. Wird ein Ordner umbenannt oder bewegt, nennt das Ereignis `change` den alten und den neuen Pfad, und jedes Fenster des Tabs mit diesem Ordner oder einem Dokument daraus geht mit. Andere Tabs erfahren den neuen Pfad nicht. Die Wahl steht in den Einstellungen und gilt für alle Tabs.

## Wie Tabs zu Monitoren werden

1. Beim Start fordert jeder Tab über die [Web Locks API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API) die kleinste freie Nummer an und hält sie, solange er offen ist. Der Browser gibt sie beim Schließen und nach einem Absturz selbst frei. Nach dem Neuladen bekommt ein Tab seine alte Nummer zurück.
2. Die Tabs melden sich über einen `BroadcastChannel` mit Titel, Programm und Lage ihrer Fenster. Daraus entstehen die kleinen Bildschirme unter „Monitore“ und beim Ziehen zur Menüleiste. Den Inhalt eines fremden Fensters kann ein Tab nicht zeigen. Sitzung, gesicherte Anordnung und Hintergrund liegen je Nummer getrennt. Der erste Monitor verwendet die bisherigen Speicherplätze weiter. Einstellungen gelten für alle, jeder Tab übernimmt Änderungen der anderen. Favoriten und Suchdienst (`web`), eingehängte Repositories (`sources`) und alles, was auf sie verweist (`desk` mit Dock, Verknüpfungen, Gruppen und Spaltenansicht), haben eigene Schlüssel, damit ein noch offener Tab mit einer älteren Aurora-Fassung sie nicht überschreibt. Änderungen am Dock aus einem solchen Tab übernimmt die neue Fassung deshalb nicht.
3. Ein Dokument im Browser kann seinen Tab nicht verlassen. Beim Verschieben öffnet der Zieltab deshalb dasselbe Programm mit Datei, Größe und Aufteilung. Das Ausgangsfenster schließt erst nach der Bestätigung des Zieltabs. Bleibt sie aus, bleibt das Fenster stehen. Empfangene Einträge werden wie eine gespeicherte Sitzung geprüft. Ein Programm mit ungesichertem Text gibt ihn über `carry` nur dieser Nachricht mit, in die Sitzung gelangt er nicht. Was beim Neustart verloren geht, meldet es über `live`. Aurora nennt es in der Rückfrage.
4. Beim Ziehen über den Rand liefert der Browser weiter Mauspositionen in Bildschirmkoordinaten. Der andere Tab rechnet sie in seine Fläche um. Das setzt 100 % Seitenzoom und nebeneinander sichtbare Browserfenster voraus.
5. Hintergrundbilder werden auf höchstens 3.840 Pixel Kantenlänge verkleinert, neu als JPEG geschrieben und in IndexedDB abgelegt. Dabei entfallen Aufnahmeort und andere Bildangaben. Die Datensicherung enthält sie nicht.

## Wie Dateien gespeichert werden

1. Änderungen werden im Tab geordnet ausgeführt. Eine IndexedDB-Transaktion vergleicht die Version des Datenbestands und schreibt die Änderungen einschließlich einer neuen Version. Bei Konkurrenz wird zuerst der inzwischen gespeicherte Stand eingelesen.
2. Andere Tabs erhalten eine Benachrichtigung. Zusätzlich liest Aurora beim Aktivieren und in sichtbaren Tabs regelmäßig die gespeicherte Version. Die Datensicherung prüft sie vor dem Export unabhängig von Benachrichtigungen.
3. Der Schreibraum vergleicht auch die Revision der Datei. Bei kollidierenden Entwürfen kann die zweite Fassung separat erhalten bleiben. Das Dokument führt bis zu 18 ältere Textstände. Die Wiederherstellung eines früheren Texts lässt sich über den Versionsverlauf kontrollieren.
4. Eine Datensicherung kann bis zu 25.000 Einträge, 120 zusätzlich installierte Apps und insgesamt 300 MiB umfassen. Das Limit gilt auch beim Einlesen. Der Import ergänzt den Bestand, benennt Kollisionen um und legt den gesicherten Papierkorb im Dokumentenbereich ab. App-Code und Einstellungen benötigen eine getrennte Auswahl.
5. Mit unterstützter Ordnerauswahl kann die Datensicherung bei Änderungen im Abstand von fünf Minuten weitere Kopien in einen freigegebenen Ordner schreiben. Das Sicherungsfenster muss dafür offen bleiben. Bewahre Sicherungen außerhalb des Browserprofils auf.
6. Verschlüsselte Sicherungen sind ab Werk aus. [sealed.js](../src/apps/sealed.js) legt die JSON-Datei in das offene Format [age](https://age-encryption.org/v1), Endung `.json.age`. Mit Kennwort leitet scrypt den Schlüssel ab. Für Empfänger kombiniert das Verfahren ML-KEM-768 mit X25519, dieser Weg gilt auch gegenüber Quantencomputern als sicher. Beide Arten öffnet auch das Programm `age` ab Version 1.3. Kennwort und Empfänger bleiben im Arbeitsspeicher des Fensters. Nach dem Schließen, Neuladen oder Verschieben auf einen anderen Monitor ist die Verschlüsselung wieder aus. Schaltest du sie aus, während ein Ordner aktiv ist, endet auch die regelmäßige Sicherung, damit dort keine lesbaren Kopien neben den verschlüsselten landen. Die Ableitung aus dem Kennwort hält den Tab bei Auroras eigenen Dateien unter einer Sekunde an, bei 250 MB insgesamt etwa eine Sekunde. Eine Datei aus einem anderen Programm darf mehr Aufwand verlangen, höchstens das Vierfache (scrypt mit logN 20). Dann steht der Tab je nach Rechner ein bis zwei Sekunden. Mit einem Empfängerschlüssel entfällt die Ableitung. Das Schlüsselpaar gibt Aurora nur als zwei Dateien aus und speichert es nicht. Der Name enthält die ersten vier Zeichen des Fingerabdrucks, damit zusammengehörige Dateien erkennbar sind.

Die Datenbank schützt den abgeschlossenen Schreibvorgang. Ein abrupt geschlossener Tab kann die jüngsten, noch nicht gespeicherten Zeichen verlieren. Bei fehlender IndexedDB kann die laufende Sitzung Dateien als Download ausgeben. Die Größen- und Löschregeln des Browsers bleiben relevant. Siehe [MDN zu Speicher und Löschregeln](https://developer.mozilla.org/en-US/docs/Web/API/Storage_API/Storage_quotas_and_eviction_criteria).

## Welche Programme wo laufen

- **Katalog**. Für feste Projektadressen verwendet Aurora [eingebettete Browserfenster](https://developer.mozilla.org/en-US/docs/Web/HTML/Reference/Elements/iframe). Kamera, Mikrofon, Bildschirmfreigabe und Standort werden nach Programmeintrag eingeschränkt. Apps derselben Herkunft teilen technisch einen Vertrauensbereich. Ein eigener Tab erlaubt andere Fensterfunktionen und ändert die Herkunft einer Seite nicht.
- **Übergabe**. [handoff.js](../src/apps/handoff.js) prüft Ziel, Dateityp, aktuelle Fassung und Dokumentadresse. Nach Auswahl und Bestätigung wird eine einzige Kopie über den Importweg der Ziel-App übergeben. Schlägt die Prüfung fehl, bleibt das Original in Aurora.
- **Browser**. Fremde Adressen laufen in einem Rahmen mit `sandbox`. Sie behalten ihre eigene Herkunft, weil viele Seiten ohne Cookies und Speicher leer bleiben. Kamera, Mikrofon, Bildschirmfreigabe und Standort sind gesperrt, das direkte Umleiten des Schreibtischs ebenfalls. In WebKit kann `history.back()` in einer Seite trotzdem den ganzen Tab zurückblättern. Öffnest du eine Seite auf Auroras eigener Adresse, bekommt sie keine gemeinsame Herkunft. Zwei Fälle kann Aurora nicht verhindern. Leitet eine fremde Seite dorthin weiter, läuft das Ziel bis zum Ende des Ladens mit gemeinsamer Herkunft, erst dann lädt Aurora es ohne neu. Bettet eine fremde Seite selbst eine solche Adresse ein, behält der innere Rahmen sie. In beiden Fällen läuft Code, der bereits auf Auroras Adresse veröffentlicht ist. Lege dort nur Projekte ab, denen du vertraust. YouTubes Player bekommt als einzige Seite die Herkunft von Aurora als Referrer, sonst verweigert er die Wiedergabe. Ob ein Rahmen wegen `X-Frame-Options` oder `frame-ancestors` leer bleibt, sagt der Browser nicht direkt. Aurora ruft die Adresse deshalb ein zweites Mal ohne Skripte in einem `object` ab. Chromium und Firefox melden dort bei einer Sperre einen Fehler, in WebKit fehlt der Eintrag in den Ladezeiten. Eine nicht erreichbare Seite sieht genauso aus, in Chromium und Firefox auch eine Fehlerseite wie 404 und ein Server, der Abrufe aus einem `object` ablehnt. Aurora merkt sich das Ergebnis deshalb nicht. „Trotzdem hier versuchen“ gilt für den Anbieter in diesem Monitor bis zum Neuladen. Ein Einmal-Link kann durch den zweiten Abruf verbraucht sein. Öffne solche Links außerhalb von Aurora. Bekannte Anbieter stehen in einer kurzen Liste und öffnen ohne diese Prüfung im eigenen Fenster, ebenso alles, was du selbst so markierst.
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
