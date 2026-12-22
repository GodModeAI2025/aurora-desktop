# Aurora Desktop

Öffne deine Programme nebeneinander, ziehe ein Fenster an den Bildschirmrand und speichere die Anordnung für morgen. Aurora läuft als HTML-Seite im Browser. Der Schreibtisch hat ein eigenes Dateisystem und braucht kein Konto.

**[Schreibtisch öffnen](https://godmodeai2025.github.io/aurora-desktop/)** · [Alle Programme](docs/Katalog.md) · [Browser testen](https://godmodeai2025.github.io/aurora-desktop/#app=help&section=test) · [Handbuch](https://godmodeai2025.github.io/aurora-desktop/#app=help)

![Programmübersicht auf dem Aurora-Schreibtisch mit Dock und Seitenleiste](docs/Schreibtisch.png)

## In drei Schritten zum Arbeitsplatz

1. Öffne [WissensTresor](https://godmodeai2025.github.io/aurora-desktop/#app=knowledge-vault). Wähle anschließend im Dock das Kalenderblatt für den TerminPlaner.
2. Ziehe die Fenster an den linken und rechten Rand. Auf einem hochkant stehenden Bildschirm nimmst du dafür Alt + Umschalt mit ↑ und ↓. Im Menü **Fenster** kannst du sie auch automatisch nebeneinander anordnen.
3. Wähle **Fenster → Anordnung sichern**. Mit **Gesicherte Anordnung öffnen** holst du die Fenster zurück. Die Web-Apps laden ihre eigenen Daten beim Start.

Brauchst du mehr Platz, öffne Aurora in weiteren Tabs. Jeder Tab ist ein eigener Monitor.

Auf einem schmalen Bildschirm arbeitet jeweils eine App im Vordergrund. Wechsle über das Dock oder die Übersicht. Über das Kontrollzentrum änderst du Darstellung, Hintergrund und Bedienhilfen.

## Was steckt drin?

| Bereich | Möglichkeiten |
| --- | --- |
| 53 Web-Apps | Das Programmfenster startet die jeweilige Web-App. Orca Remote öffnet aus technischen Gründen einen eigenen Tab. Weitere 45 Projektseiten und 14 Repositories ohne eigene Webseite sind getrennt aufgeführt. |
| 12 integrierte Werkzeuge | Programme, Dateien, Schreibraum, Rechner, Terminal, Werkbank, Browser, App-Verwaltung, Datensicherung, Einstellungen, Handbuch und MD Diff |
| Fenster und Schreibtische | Drei benennbare Arbeitsbereiche, Fensterübersicht, Minimieren, Wechseln und Wiederherstellen. Hälften, Viertel, Drittel und zwei Drittel per Taste oder Auswahl, die meisten auch durch Ziehen an den Rand. Auf hochkant stehenden Bildschirmen liegen die Teile übereinander. Favoriten und Gruppen für häufig genutzte Programme. |
| Mehrere Monitore | Jeder Tab ist ein Monitor mit eigenen Fenstern, eigenen Schreibtischen und eigenem Hintergrundbild. Fenster wandern per Menü, Taste oder Ziehen hinüber. |
| Browser | Webseiten und Suche mit Tabs, Favoriten und Verlauf. Seiten, die keine Einbettung erlauben, öffnen in einem eigenen Browserfenster. |
| Dokumente | Dateien ablegen, suchen, umbenennen, verschieben, kopieren, in den Papierkorb legen und zurückholen. ZIP-Archive ansehen, entpacken und Ordner herunterladen. |
| Schreiben | Text und Markdown mit Vorschau, Wortziel, früheren Fassungen und Druckansicht. MD Diff vergleicht zwei Texte. |
| Eigene Apps | HTML in der Werkbank entwickeln, in einer eingeschränkten Vorschau öffnen und als App installieren. Auch HTML-Dateien, ZIPs und unterstützte BrowserOS-Pakete lassen sich hinzufügen. |

![Aurora mit mehreren angeordneten Fenstern](docs/Fenster.png)

## Mehrere Monitore

Öffne Aurora in einem zweiten Tab oder wähle **Darstellung → Monitore → Neuer Monitor**. In der Menüleiste erscheint die Nummer des Monitors. Lege die Tabs in getrennte Browserfenster, wenn du sie auf mehrere Bildschirme verteilen willst. Die Zahl der Tabs ist nicht begrenzt.

- **Verschieben.** Wähle in den Fensteroptionen **Auf Monitor 2 bewegen**, drücke Alt + Umschalt + N oder ziehe das Fenster auf einen anderen sichtbaren Monitor. Über **Monitore** holst du ein Fenster zurück.
- **Was mitkommt.** Dokumente, Ordner, die Texte in MD Diff und die Adressen im Browser öffnen drüben mit demselben Stand, der Rechner mit der aktuellen Eingabe. Eine laufende Web-App, eine Vorschau und das Terminal können den Tab nicht wechseln. Sie starten auf dem anderen Monitor neu, Aurora fragt vorher nach.
- **Was für alle gilt.** Dateien, Dock, Favoriten und Einstellungen sind gemeinsam. Hintergrund und gesicherte Anordnung gehören zum Monitor und bleiben erhalten. Seine Fenster holst du nach dem erneuten Öffnen über **Fenster → Letzte Sitzung öffnen** zurück.

Die Tabs müssen im selben Browserprofil unter derselben Adresse laufen. In Safari funktioniert die Verbindung nicht, wenn du die HTML-Datei per Doppelklick startest.

## Browser

Tippe eine Adresse oder einen Suchbegriff ein. Der Stern legt Seiten auf die Startseite. Zur Auswahl stehen Bing, DuckDuckGo, Startpage und Google.

Viele große Webseiten verbieten die Anzeige innerhalb anderer Seiten, darunter GitHub, YouTube und die meisten Nachrichtenseiten. Eine HTML-Seite kann diese Sperre nicht aufheben. Aurora erkennt sie und öffnet die Adresse in einem eigenen Browserfenster über dem Schreibtisch. Hält dein Browser das Fenster zurück, klicke auf **Fenster öffnen**. Folgst du innerhalb einer Seite einem Link, zeigt das Adressfeld weiter die Seite, die du selbst geöffnet hast. YouTube-Videos spielt der Player zum Einbetten ab, YouTube erfährt dabei die Adresse von Aurora.

## Von einer App zur nächsten

Öffne das Menü einer Datei und wähle **Kopie in App öffnen**. Prüfe das Ziel und bestätige. Die Übergabe erfolgt einmalig in ein neues Fenster. Die Originaldatei bleibt im Schreibtisch erhalten.

| Datei | Ziel |
| --- | --- |
| TXT, MD, MARKDOWN oder DOCX | Leselicht als Teleprompter |
| MD oder TXT | WissensTresor für eine neue Notiz |
| CSV | Tabellen BI für ein neues Blatt |
| PNG, JPEG oder WebP | QR Studio für einen Bildcode |

Für die direkte Übergabe müssen beide Seiten dieselbe Herkunft haben. Bei direktem Dateistart oder abweichender Herkunft erhältst du eine Kopie zum manuellen Import. Web-Apps können importierte Daten selbst dauerhaft speichern.

## Bedienung

| Kurzbefehl | Wirkung |
| --- | --- |
| Alt + K | Programme, Dateien und Aktionen suchen |
| Alt + N | Neues Dokument anlegen |
| Alt + ← oder → | Fenster an einem Rand ausrichten |
| Alt + Umschalt + ← → ↑ ↓ | Linke, rechte, obere oder untere Hälfte |
| Alt + Umschalt + U, I, J, K | Viertel links oben, rechts oben, links unten, rechts unten |
| Alt + Umschalt + D, F, G | Erstes, mittleres, letztes Drittel |
| Alt + Umschalt + E, R, T | Zwei Drittel am Anfang, in der Mitte, am Ende |
| Alt + Umschalt + ↵, C, ⌫ | Maximieren, zentrieren, zurück zur freien Größe |
| Alt + Umschalt + N | Fenster auf den nächsten Monitor schieben |
| Alt + ↑ | Fensterübersicht öffnen |
| Alt + M oder J | Minimieren oder zum nächsten Fenster wechseln |
| Alt + D | Schreibtisch zeigen und Fenster zurückholen |
| Alt + 1, 2 oder 3 | Schreibtisch wechseln |
| Esc | Dialog oder Übersicht verlassen |

Auf dem Mac entspricht Alt der Wahltaste ⌥. Statt Alt + Umschalt geht auch Strg + Alt mit denselben Buchstaben wie in Magnet, solange Magnet oder ein ähnliches Programm diese Tasten nicht selbst abfängt. Steht der Cursor in einem Textfeld, wirkt Strg + Alt mit den Pfeilen, auf dem Mac auch mit den Buchstaben. Klicke sonst zuerst auf eine freie Stelle der Titelleiste, ebenso wenn die Web-App selbst Tastenkürzel verwendet. Auf dem Schreibtisch öffnet auch ⌘ K oder Strg + K die Suche. Browser und Betriebssystem können Kombinationen selbst belegen.

## Speicher und Datenschutz

- Die Browserdaten gehören zum jeweiligen Profil und zur aktuellen Adresse. Dateien und installierte Programme liegen in IndexedDB. Einstellungen und Fensterpositionen werden getrennt gespeichert. Eine Warnung weist auf einen Betrieb nur im Arbeitsspeicher hin.
- **Datensicherung** exportiert eine unverschlüsselte JSON-Datei. Der Export enthält Dokumente, Versionsverläufe, Papierkorb und Einstellungen, dazu Favoriten und gemerkte Anbieter des Browsers. App-Code kannst du hinzufügen. Sichere Aufnahmen, Datenbanken und Sitzungen der Web-Apps in den Apps selbst. Bewahre Sicherungen geschützt auf.
- Nach dem erfolgreichen Zwischenspeichern per Service Worker kannst du Aurora und die eingebauten Werkzeuge auch ohne Netz erneut öffnen. Die Onlineausgabe lädt die Web-Apps beim Öffnen von ihren Projektadressen. Die separat erstellbare lokale Ausgabe kann lokale Kopien einbinden.
- Programme derselben Herkunft teilen den Speicherbereich. Nutze für sensible Aufgaben ein getrenntes Browserprofil und nur vertrauenswürdige Programme. Der Browser entscheidet über Kamera, Mikrofon, Bildschirmfreigabe und Standort. Für Funktionen wie Bild-in-Bild kannst du den Pfeil in der Titelleiste zum Öffnen im eigenen Tab nutzen.
- Die Oberfläche ist ein Browser-Arbeitsplatz. Das Terminal arbeitet innerhalb dieses Schreibtischs. Nutze `help` für die Befehle und `man cp` als Beispiel. Die App startet keine Shell auf dem Rechner.

## WebMCP

Mit [WebMCP](https://developer.chrome.com/blog/webmcp-epp) stellt eine Webseite kompatiblen Browserassistenten bestimmte Werkzeuge zur Verfügung. Öffne [Hilfe → WebMCP](https://godmodeai2025.github.io/aurora-desktop/#app=help&section=mcp) und prüfe die Verfügbarkeit. Bitte den Assistenten zum Beispiel „Finde ein Programm für Tabellen und öffne es.“ Prüfe den Vorschlag im Dialog und bestätige oder verwerfe ihn.

- `aurora_programme` durchsucht die freigegebene Programmliste.
- `aurora_starten` öffnet eine freigegebene App nach Bestätigung.
- `aurora_anordnen` ordnet die Fenster nach Bestätigung an.

Die Schnittstelle ist experimentell. Diese Werkzeuge geben keine Dateien, installierten Apps, Terminalbefehle oder Fensterverläufe an den Assistenten. Die normale Suche funktioniert auch ohne WebMCP.

## Entwicklung

Benötigt werden Node.js ab Version 22 und npm. Das fertige `index.html` enthält die Programmoberfläche, Symbole, Hintergrund und Bibliotheken. Für die Webfassung mit Offline-Start gehören Manifest, Service Worker und App-Symbole dazu.

```sh
npm ci
npm run build
npm run catalog
npm start
```

Öffne danach [127.0.0.1 auf Port 4178](http://127.0.0.1:4178/). Die Web-Apps des Standardkatalogs brauchen auch bei diesem Start eine Internetverbindung.

[Aufbau und Import](docs/Architektur.md) · [Prüfanleitung](docs/Pruefen.md) · [Gestaltung und Bildherkunft](docs/Gestaltung.md) · [Quellen und Lizenzen](THIRD_PARTY_NOTICES.md)
