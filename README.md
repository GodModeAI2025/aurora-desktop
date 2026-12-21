# Aurora Desktop

Öffne deine Programme nebeneinander, ziehe ein Fenster an den Bildschirmrand und speichere die Anordnung für morgen. Aurora läuft als HTML-Seite im Browser. Der Schreibtisch hat ein eigenes Dateisystem und braucht kein Konto.

**[Schreibtisch öffnen](https://godmodeai2025.github.io/aurora-desktop/)** · [Alle Programme](docs/Katalog.md) · [Browser testen](https://godmodeai2025.github.io/aurora-desktop/#app=help&section=test) · [Handbuch](https://godmodeai2025.github.io/aurora-desktop/#app=help)

![Programmübersicht auf dem Aurora-Schreibtisch mit Dock und Seitenleiste](docs/Schreibtisch.png)

## In drei Schritten zum Arbeitsplatz

1. Öffne [WissensTresor](https://godmodeai2025.github.io/aurora-desktop/#app=knowledge-vault). Wähle anschließend im Dock das Kalenderblatt für den TerminPlaner.
2. Ziehe die Fenster an den linken und rechten Rand. Im Menü **Fenster** kannst du sie auch automatisch nebeneinander anordnen.
3. Wähle **Fenster → Anordnung sichern**. Mit **Gesicherte Anordnung öffnen** holst du die Fenster zurück. Die Web-Apps laden ihre eigenen Daten beim Start.

Auf einem schmalen Bildschirm arbeitet jeweils eine App im Vordergrund. Wechsle über das Dock oder die Übersicht. Über das Kontrollzentrum änderst du Darstellung, Hintergrund und Bedienhilfen.

## Was steckt drin?

| Bereich | Möglichkeiten |
| --- | --- |
| 40 Web-Apps | Das Programmfenster startet die jeweilige Web-App. Orca Remote öffnet aus technischen Gründen einen eigenen Tab. Weitere 43 Projektseiten sind getrennt aufgeführt. |
| 12 integrierte Werkzeuge | Programme, Dateien, Schreibraum, Rechner, Terminal, Werkbank, Webfenster, App-Verwaltung, Datensicherung, Einstellungen, Handbuch und MD Diff |
| Fenster und Schreibtische | Drei benennbare Arbeitsbereiche, Fensterübersicht, Hälften und Viertel, Minimieren, Wechseln und Wiederherstellen. Favoriten und Gruppen für häufig genutzte Programme. |
| Dokumente | Dateien ablegen, suchen, umbenennen, verschieben, kopieren, in den Papierkorb legen und zurückholen. ZIP-Archive ansehen, entpacken und Ordner herunterladen. |
| Schreiben | Text und Markdown mit Vorschau, Wortziel, früheren Fassungen und Druckansicht. MD Diff vergleicht zwei Texte. |
| Eigene Apps | HTML in der Werkbank entwickeln, in einer eingeschränkten Vorschau öffnen und als App installieren. Auch HTML-Dateien, ZIPs und unterstützte BrowserOS-Pakete lassen sich hinzufügen. |

![Aurora mit mehreren angeordneten Fenstern](docs/Fenster.png)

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
| Alt + ↑ | Fensterübersicht öffnen |
| Alt + M oder J | Minimieren oder zum nächsten Fenster wechseln |
| Alt + D | Schreibtisch zeigen und Fenster zurückholen |
| Alt + 1, 2 oder 3 | Schreibtisch wechseln |
| Esc | Dialog oder Übersicht verlassen |

Auf dem Mac entspricht Alt der Wahltaste ⌥. Klicke in die Titelleiste, wenn die Web-App selbst Tastenkürzel verwendet. Auf dem Schreibtisch öffnet auch ⌘ K oder Strg + K die Suche. Browser und Betriebssystem können Kombinationen selbst belegen.

## Speicher und Datenschutz

- Die Browserdaten gehören zum jeweiligen Profil und zur aktuellen Adresse. Dateien und installierte Programme liegen in IndexedDB. Einstellungen und Fensterpositionen werden getrennt gespeichert. Eine Warnung weist auf einen Betrieb nur im Arbeitsspeicher hin.
- **Datensicherung** exportiert eine unverschlüsselte JSON-Datei. Der Export enthält Dokumente, Versionsverläufe, Papierkorb und Einstellungen. App-Code kannst du hinzufügen. Sichere Aufnahmen, Datenbanken und Sitzungen der Web-Apps in den Apps selbst. Bewahre Sicherungen geschützt auf.
- Nach dem erfolgreichen Zwischenspeichern per Service Worker kannst du Aurora und die eingebauten Werkzeuge auch ohne Netz erneut öffnen. Die Onlineausgabe lädt die Web-Apps beim Öffnen von ihren Projektadressen. Die separat erstellbare lokale Ausgabe kann lokale Kopien einbinden.
- Programme derselben Herkunft teilen den Speicherbereich. Nutze für sensible Aufgaben ein getrenntes Browserprofil und nur vertrauenswürdige Programme. Der Browser entscheidet über Kamera, Mikrofon und Bildschirmfreigabe. Für Funktionen wie Bild-in-Bild kannst du den Pfeil in der Titelleiste zum Öffnen im eigenen Tab nutzen.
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
