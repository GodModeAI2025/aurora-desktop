# Quellen und Lizenzen

Aurora Desktop ist eine eigenständige Umsetzung eines Browser-Schreibtischs von GodModeAI2025. Die Bedienmuster orientieren sich an Desktop-Systemen. Das Projekt verwendet eigene Gestaltung, App-Symbole auf Basis von Lucide und ein eigens erzeugtes [Hintergrundmotiv](docs/Gestaltung.md). Die Angabe BrowserOS bezeichnet die unterstützten Importformate. Das ursprüngliche Archiv und seine Beispielprogramme sind kein Bestandteil der öffentlichen Ausgabe.

Die [Hinweise zu Aurora](licenses/Aurora.txt) und die folgenden Lizenztexte sind auch offline unter **Handbuch → Lizenzen** enthalten.

| Verwendung | Quelle | Lizenztext |
| --- | --- | --- |
| Funktionssymbole | [Lucide Static](https://github.com/lucide-icons/lucide) 1.94.0 | [ISC und Hinweise zu Feather](licenses/lucide-static.txt) |
| Bereinigung der Markdown-Vorschau | [DOMPurify](https://github.com/cure53/DOMPurify) 3.5.2 | [Lizenz](licenses/dompurify.txt) |
| Markdown | [Marked](https://github.com/markedjs/marked) 18.4.2 | [Lizenz](licenses/marked.txt) |
| ZIP-Dateien | [fflate](https://github.com/101arrowz/fflate) 0.8.4 | [MIT](licenses/fflate.txt) |
| Verschlüsselte Sicherungen | [age-encryption](https://github.com/FiloSottile/typage) 0.4.0 | [BSD 3-Clause](licenses/age-encryption.txt) |
| Kryptografie für age | [noble-ciphers](https://github.com/paulmillr/noble-ciphers) 2.5.0 | [MIT](licenses/noble-ciphers.txt) |
| Kryptografie für age | [noble-curves](https://github.com/paulmillr/noble-curves) 2.5.0 | [MIT](licenses/noble-curves.txt) |
| Kryptografie für age | [noble-hashes](https://github.com/paulmillr/noble-hashes) 2.5.0 | [MIT](licenses/noble-hashes.txt) |
| Kryptografie für age | [noble-post-quantum](https://github.com/paulmillr/noble-post-quantum) 0.8.0 | [MIT](licenses/noble-post-quantum.txt) |
| Kodierung für age | [scure-base](https://github.com/paulmillr/scure-base) 2.5.1 | [MIT](licenses/scure-base.txt) |
| Zeilenvergleich | [jsdiff](https://github.com/kpdecker/jsdiff) 9.0.0 | [BSD 3-Clause](licenses/diff.txt) |
| Gestaltungshilfe | [Apple Design Skill von Peilin Wu](https://github.com/dickwu/apple-design-skill/tree/eb3fb3a0dccdd957c53a48a28c258cd9163d942b) | [MIT](licenses/apple-design-wu.txt) |
| Gestaltungshilfe | [Apple Design von Emil Kowalski](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95/skills/apple-design) | [MIT](licenses/apple-design-kowalski.txt) |

Das [GitHub-Zeichen](https://github.com/logos) kennzeichnet ausschließlich den Projektlink. Die separat im [Katalog](docs/Katalog.md) verlinkten Anwendungen behalten ihre eigenen Lizenz- und Datenschutzhinweise.

Die Entwicklung nutzt [esbuild](https://github.com/evanw/esbuild), [resvg-js](https://github.com/thx/resvg-js), [Playwright](https://github.com/microsoft/playwright) und [axe-core](https://github.com/dequelabs/axe-core). Ihre Versionen und Bezugsquellen sind im [Lockfile](package-lock.json) dokumentiert. Die vier Werkzeuge werden nicht als Teil der Browser-Laufzeit ausgeliefert.
