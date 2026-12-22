import fs from 'node:fs/promises';
import { catalog, groups, site } from '../src/catalog.js';

const apps = [...catalog({}).values()];
const url = site + 'aurora-desktop/';
const list = [
  '# Programme und Projektseiten',
  '',
  'Über die Programmsuche oder die Kategorie links im Fenster öffnest du die gewünschte App. Ein Rechtsklick zeigt Details und die Optionen für Dock und Schreibtisch.',
  '',
  'Die Links in der ersten Spalte öffnen die App in Aurora. Orca Remote benötigt einen eigenen Tab, den du direkt aus der Programmliste öffnen kannst.',
  '',
];
for (const [group, [name]] of Object.entries(groups)) {
  const rows = apps.filter((a) => a.kind === 'web' && a.group === group);
  if (!rows.length) continue;
  list.push('## ' + name, '', '| Programm | Einsatz | Direkt zur App |', '| --- | --- | --- |');
  for (const a of rows) {
    const link = a.features.includes('tab') ? url : url + '#app=' + encodeURIComponent(a.id);
    list.push(
      '| [' +
        a.name +
        '](' +
        link +
        ') | ' +
        a.description +
        ' | [Webseite](' +
        a.url +
        ') · [Code](' +
        a.repo +
        ') |',
    );
  }
  list.push('');
}
list.push('## Integrierte Werkzeuge', '', '| Werkzeug | Einsatz |', '| --- | --- |');
for (const a of apps.filter((a) => a.kind === 'builtin')) {
  const label = a.id === 'editor' ? a.name + ' (Alt + N)' : '[' + a.name + '](' + url + '#app=' + a.id + ')';
  list.push('| ' + label + ' | ' + a.description + (a.repo ? ' [Code](' + a.repo + ')' : '') + ' |');
}
list.push(
  '',
  '## Projektseiten',
  '',
  'In Aurora findest du diese Seiten unter [Programme → Projektseiten](' +
    url +
    '#app=library&section=page). Die Links hier führen direkt zum jeweiligen Projekt.',
  '',
);
for (const a of apps.filter((a) => a.kind === 'page')) {
  list.push('- [' + a.name + '](' + a.url + ') · [Repository](' + a.repo + ')');
}
list.push(
  '',
  '## Repositories',
  '',
  'Diese Projekte haben keine eigene Webseite. In Aurora stehen sie unter [Programme → Repositories](' +
    url +
    '#app=library&section=repo) und öffnen auf GitHub.',
  '',
);
for (const a of apps.filter((a) => a.kind === 'repo')) {
  list.push('- [' + a.name + '](' + a.repo + ') · ' + a.description);
}
const count = (k) => apps.filter((a) => a.kind === k).length;
if (apps.some((a) => a.repo && !list.some((l) => l.includes('](' + a.repo + ')'))))
  throw Error('Katalog unvollständig');
await fs.writeFile(new URL('../docs/Katalog.md', import.meta.url), list.join('\n') + '\n');
console.log(
  count('web'),
  'Web-Apps,',
  count('builtin'),
  'Werkzeuge,',
  count('page'),
  'Projektseiten,',
  count('repo'),
  'Repositories',
);
