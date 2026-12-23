import {
  $,
  $$,
  el,
  esc,
  choose,
  on,
  delegate,
  match,
  collate,
  formatDate,
  bytes,
  plural,
  download,
  isTouch,
} from '../core/base.js';
import {
  HOME,
  DESK,
  DATA,
  TRASH,
  leaf,
  parent,
  join,
  size,
  isUnder,
  textFile,
  ext,
  unique,
  checkName,
  fixed,
  makeFile,
  ensureParent,
} from '../core/volume.js';
import { pack, unpack, addEntries, readData, types } from '../core/archive.js';
import { icon, btn, folderArt } from '../ui/icons.js';
import { showDialog, confirmAction, menu, showNotice, ask, safe } from '../ui/panels.js';

import { canShare, shareFile } from './handoff.js';

export const folders = [
  ['/', 'Aurora', 'hard-drive'],
  [DESK, 'Schreibtisch', 'monitor'],
  [HOME, 'Dokumente', 'file-text'],
  ['/Projekte', 'Projekte', 'folder-kanban'],
  ['/Downloads', 'Downloads', 'download'],
  [DATA, 'App-Daten', 'package'],
  [TRASH, 'Papierkorb', 'trash-2'],
];
const images = /^image\/(png|jpeg|webp|gif|avif)$/;
export const kind = (f) => (f.type === 'dir' ? 'Ordner' : (ext(f.path) || 'Datei').toUpperCase());
export function fileSymbol(f) {
  const suffix = ext(f.path);
  if (f.type === 'dir') return folderArt();
  const sym =
    {
      zip: 'file-archive',
      pdf: 'file-text',
      json: 'file-json',
      md: 'file-pen-line',
      html: 'file-code-2',
      js: 'file-code-2',
      css: 'file-code-2',
      csv: 'file-spreadsheet',
    }[suffix] ||
    (f.mime?.startsWith('image/')
      ? 'file-image'
      : f.mime?.startsWith('video/')
        ? 'film'
        : f.mime?.startsWith('audio/')
          ? 'file-audio'
          : 'file-text');
  return icon(sym, 25, 1.55);
}
export function pickFolder(os, title, initial = HOME, except = null) {
  const valid = [...os.fs.files.values()]
    .filter((f) => f.type === 'dir' && !isUnder(f.path, TRASH) && (!except || !isUnder(f.path, except)))
    .sort((a, b) => collate(a.path, b.path));
  return showDialog({
    title,
    body: `<label class="field">Zielordner<select name="dir">${valid.map((f) => `<option value="${esc(f.path)}" ${f.path === initial ? 'selected' : ''}>${esc(f.path === '/' ? 'Aurora' : f.path)}</option>`).join('')}</select></label>`,
    ok: 'Auswählen',
    validate: (data) => data.dir,
  });
}
export async function ingest(os, files, dir = HOME) {
  if (!files.length) return;
  if (isUnder(dir, TRASH)) throw Error('Öffne zum Import einen aktiven Ordner.');
  if (files.length > 1500 || files.reduce((s, f) => s + f.size, 0) > 160 * 1024 * 1024)
    throw Error('Wähle höchstens 1.500 Dateien und 160 MB pro Import.');
  const items = [];
  for (const file of files)
    items.push({ name: file.webkitRelativePath || file.name, ...(await readData(file)) });
  const paths = await os.fs.change((map) => addEntries(map, dir, items));
  showNotice(
    plural(items.length, 'Datei') + ' nach „' + leaf(dir) + '“ importiert.',
    () => os.launch('files', { path: dir }),
    'Anzeigen',
  );
  return paths;
}
export async function exportItem(fs, path) {
  const f = fs.get(path);
  if (!f) throw Error('Datei fehlt.');
  if (f.type === 'dir') download(await pack(fs, path), leaf(path) + '.zip', 'application/zip');
  else download(f.data, leaf(path), f.mime || 'application/octet-stream');
}
async function extract(os, file) {
  const data = await file.data.arrayBuffer();
  const files = unpack(new Uint8Array(data));
  if (!files.length) throw Error('Das Archiv ist leer.');
  const name = leaf(file.path).replace(/\.zip$/i, '') || 'Entpackt';
  const dir = await os.fs.change((map) => {
    const d = unique(map, parent(file.path), name);
    ensureParent(map, d);
    map.set(d, makeFile(d));
    addEntries(map, d, files);
    return d;
  });
  os.launch('files', { path: dir });
}
// The entry being dragged. It may land in another Files window. Its path can only be read on the drop.
let dragged = '';
const dragType = 'application/x-aurora-path';
export function fileManager(w, os, args) {
  w.body.classList.add('files');
  w.node.classList.add('with-sidebar');
  const fs = os.fs,
    nav = [],
    forward = [];
  let dir = HOME,
    order = 'name',
    reverse = false,
    chosen = '',
    shown = '',
    picture = '',
    first = '';
  w.tools.innerHTML = `${btn('side', 'panel-left', 'Seitenleiste ein- oder ausblenden')}${btn('back', 'chevron-left', 'Zurück')}${btn('forward', 'chevron-right', 'Vorwärts')}<h1></h1>
   <div class="segment">${btn('list', 'list', 'Liste')}${btn('columns', 'columns-3', 'Spalten')}</div>
   ${btn('new', 'plus', 'Neu oder importieren')}${btn('view', 'arrow-down-wide-narrow', 'Sortieren')}
   <label class="search">${icon('search', 15)}<input type="search" aria-label="Dateien suchen" placeholder="Suchen"></label>`;
  w.body.innerHTML = `<aside class="sidebar" aria-label="Orte"><nav><h3>Orte</h3>
    ${folders.map(([id, n, s]) => `<button data-dir="${id}">${icon(s)}${n}</button>`).join('')}</nav>
    <button class="add-app" data-do="backup">${icon('archive-restore')} Datensicherung</button>
    </aside>
    <div class="files-main">
      <div class="breadcrumbs"><div></div>${btn('purge', 'trash-2', 'Papierkorb leeren') + btn('add', 'plus', 'Neu oder importieren') + btn('sites', 'panel-left', 'Orte')}</div>
      <label class="narrow-search search">${icon('search')}<input type="search" aria-label="Dateien suchen" placeholder="Dateien suchen"></label>
      <div class="file-head"><button data-order="name">Name</button><button data-order="time">Geändert</button><button data-order="size">Größe</button></div>
      <div class="file-list"></div><footer class="lib-status" aria-live="polite"></footer>
    </div>`;
  const list = $('.file-list', w.body),
    bar = $('.breadcrumbs div', w.body),
    search = $('input', w.tools),
    small = $('input', w.body);
  const control = (id) => $('[data-do=' + id + ']', w.node);
  function open(path, method = 'normal') {
    if (fs.get(path)?.type !== 'dir') return showNotice('Dieser Ordner ist nicht mehr verfügbar.');
    if (path !== dir && method === 'normal') {
      nav.push(dir);
      forward.length = 0;
    }
    dir = w.path = path;
    chosen = '';
    search.value = small.value = '';
    list.scrollTop = 0;
    render();
    os.wm.save();
  }
  function newItems(b) {
    const choices = [
      ['Neues Dokument', 'file-plus', () => os.newText(dir)],
      [
        'Neuer Ordner …',
        'folder-plus',
        async () => {
          const n = await ask('Neuer Ordner', 'Ordnername', 'Neuer Ordner', 'Anlegen', checkName);
          if (n) await fs.create(dir, n);
        },
      ],
      null,
      [
        'Dateien importieren …',
        'file-up',
        async () => {
          const d = dir;
          await ingest(os, await choose('', true), d);
        },
      ],
      'webkitdirectory' in document.createElement('input') && [
        'Ordner importieren …',
        'folder-input',
        async () => {
          const d = dir;
          await ingest(os, await choose('', true, true), d);
        },
      ],
      null,
      ['Ordner als ZIP exportieren', 'archive', () => exportItem(fs, dir)],
    ];
    menu(b, choices, 'Neu oder importieren', 'right', true);
  }
  function fileActions(path, b) {
    const f = fs.get(path);
    if (!f) return;
    const trash = isUnder(f.path, TRASH),
      folder = f.type === 'dir',
      editable = !fixed.includes(path) && !trash;
    const restore = async () => {
      const dest = await fs.restore(f.path);
      showNotice('Wiederhergestellt in „' + leaf(parent(dest)) + '“.', () => open(parent(dest)), 'Anzeigen');
    };
    menu(
      b,
      [
        !trash && [
          'Öffnen',
          folder ? 'folder-open' : 'file',
          () => (folder ? open(path) : os.openFile(path)),
        ],
        !folder && canShare(path) && ['Kopie in App öffnen …', 'share', () => shareFile(os, path)],
        !trash &&
          ext(path) === 'zip' &&
          f.data instanceof Blob && ['Entpacken', 'archive-restore', () => extract(os, f)],
        !trash &&
          textFile(f) &&
          ['html', 'htm'].includes(ext(path)) && [
            'In der Werkbank ansehen',
            'square-code',
            () => os.launch('workshop', { localPage: path }),
          ],
        !trash &&
          ['html', 'htm', 'zip'].includes(ext(path)) && [
            'Als App installieren …',
            'package-plus',
            () => os.launch('install', { importPath: path }),
          ],
        [folder ? 'ZIP herunterladen' : 'Herunterladen', 'download', () => exportItem(fs, path)],
        editable && [
          'Umbenennen …',
          'pencil',
          async () => {
            const name = await ask('Umbenennen', 'Neuer Name', leaf(path), 'Umbenennen', checkName);
            if (name && name !== leaf(path)) await fs.move(path, join(parent(path), name));
          },
        ],
        editable && [
          'Duplizieren',
          'copy',
          () => fs.move(path, unique(fs.files, parent(path), leaf(path)), true),
        ],
        editable && [
          'Bewegen …',
          'folder-input',
          async () => {
            const d = await pickFolder(os, '„' + leaf(path) + '“ bewegen', parent(path), path);
            if (d && d !== parent(path)) await fs.move(path, join(d, leaf(path)));
          },
        ],
        parent(path) === TRASH && ['Wiederherstellen', 'undo-2', restore],
        parent(path) === TRASH && [
          'Endgültig löschen …',
          'trash-2',
          async () => {
            if (
              await confirmAction(
                '„' + leaf(path) + '“ endgültig löschen?',
                'Dies entfernt den Eintrag und alle seine Inhalte.',
                'Endgültig löschen',
                true,
              )
            )
              await fs.purge(path, f.rev);
          },
        ],
        editable && [
          'In den Papierkorb',
          'trash-2',
          async () => {
            const id = await fs.trash(path);
            showNotice('„' + leaf(path) + '“ ist im Papierkorb.', () => fs.restore(id));
          },
        ],
      ],
      leaf(path),
      'right',
    );
  }
  // On touch screens the long press belongs to the menu.
  const drags = (path) =>
    !isTouch() && !fixed.includes(path) && !isUnder(path, TRASH) ? 'draggable="true"' : '';
  const sorted = (rows) =>
    rows.sort((a, b) => {
      const cmp =
        order === 'size'
          ? size(b) - size(a)
          : order === 'time'
            ? b.time - a.time
            : collate(leaf(a.path), leaf(b.path));
      return a.type !== b.type ? (a.type === 'dir' ? -1 : 1) : reverse ? -cmp : cmp;
    });
  // As in the Finder: every folder on the way stands in its own column, the chosen file at the end.
  function columns(way) {
    const row = (f) => {
      const folder = f.type === 'dir',
        on = f.path === chosen || way.includes(f.path);
      return `<div class="column-row" data-file="${esc(f.path)}"><button class="entry" data-do="pick" title="${esc(f.path)}" ${drags(f.path)} ${on ? 'aria-current="true"' : ''}>${fileSymbol(f)}<span>${esc(leaf(f.path))}</span>${folder ? icon('chevron-right', 13) : ''}</button>${btn('more', 'ellipsis', 'Aktionen für ' + leaf(f.path))}</div>`;
    };
    const f = fs.get(chosen),
      mime = f && (types[ext(chosen)] || f.mime);
    if (picture) URL.revokeObjectURL(picture);
    picture = f && images.test(mime) ? URL.createObjectURL(new Blob([f.data], { type: mime })) : '';
    return (
      way
        .map(
          (p) =>
            `<section class="column" data-in="${esc(p)}" aria-label="Spalte ${esc(leaf(p))}">${
              sorted(fs.list(p)).map(row).join('') || '<p class="muted">Leer</p>'
            }</section>`,
        )
        .join('') +
      (f
        ? `<section class="column column-info" data-file="${esc(chosen)}" aria-label="Vorschau">
        ${picture ? `<img alt="" src="${picture}">` : typeof f.data === 'string' && f.data.trim() ? `<pre aria-hidden="true">${esc(f.data.slice(0, 700))}</pre>` : fileSymbol(f)}
        <h2>${esc(leaf(chosen))}</h2><p class="muted">${esc(kind(f))} · ${bytes(size(f))}<br>Geändert ${esc(formatDate(f.time))}</p>
        <div class="inline-actions">${isUnder(chosen, TRASH) ? '' : '<button class="button primary" data-do="entry">Öffnen</button>'}<button class="button" data-do="more">Aktionen</button></div></section>`
        : '')
    );
  }
  function pick(path, method, again) {
    if (fs.get(path)?.type === 'dir') {
      open(path, method);
      return focusRow(path);
    }
    if (path === chosen && again && !isUnder(path, TRASH)) return os.openFile(path);
    if (parent(path) !== dir) open(parent(path), method);
    chosen = path;
    render();
    focusRow(path);
  }
  // Safari does not focus a clicked button, and the arrow keys start from the focused row.
  const rowOf = (path) => $$('.column-row, .file-row', list).find((r) => r.dataset.file === path);
  const focusRow = (path) => rowOf(path)?.firstElementChild.focus({ preventScroll: true });
  // Where the focus goes when the list is drawn again: the row itself, its neighbours, their folder.
  function around(path) {
    const rows = [...(rowOf(path)?.parentNode.children || [])].map((r) => r.dataset.file),
      at = rows.indexOf(path);
    return [path, ...rows.slice(at + 1), ...rows.slice(0, Math.max(at, 0)).reverse(), parent(path)];
  }
  // After a move the new path of everything that is shown follows from the old one.
  function render(now = (path) => path) {
    const { activeElement } = document,
      held = list.contains(activeElement) && activeElement.closest('[data-file]')?.dataset.file,
      near = held ? around(held).map(now) : [];
    if (shown) shown = shown.split('|').map(now).join('|');
    chosen = now(chosen);
    dir = w.path = now(dir);
    for (const way of [nav, forward]) way.splice(0, way.length, ...way.map(now));
    while (fs.get(dir)?.type !== 'dir') dir = w.path = parent(dir);
    if (!fs.get(chosen) || parent(chosen) !== dir) chosen = '';
    w.rename(leaf(dir));
    $('h1', w.tools).textContent = w.title;
    const trash = isUnder(dir, TRASH);
    for (const id of ['new', 'add']) control(id).disabled = trash;
    control('purge').hidden = dir !== TRASH || !fs.list(dir).length;
    control('back').disabled = !nav.length;
    control('forward').disabled = !forward.length;
    for (const b of $$('aside button[data-dir]', w.body))
      b.setAttribute('aria-pressed', String(b.dataset.dir === dir));
    const bits = dir.split('/').filter(Boolean),
      way = ['/', ...bits.map((_, i) => '/' + bits.slice(0, i + 1).join('/'))];
    bar.innerHTML = way
      .map((p) => `<button data-dir="${esc(p)}">${esc(leaf(p))}</button>`)
      .join(icon('chevron-right', 12));
    bar.scrollLeft = bar.scrollWidth;
    const q = search.value.trim();
    const rows = q
      ? [...fs.files.values()].filter(
          (f) =>
            f.path !== dir &&
            isUnder(f.path, dir) &&
            isUnder(f.path, TRASH) === trash &&
            match(leaf(f.path), q),
        )
      : fs.list(dir);
    sorted(rows);
    for (const id of ['list', 'columns'])
      control(id).setAttribute('aria-pressed', String(os.prefs.columns === (id === 'columns')));
    const finder = os.prefs.columns && !q;
    $('.file-head', w.body).hidden = finder;
    for (const b of $$('[data-order]', w.body)) {
      const term = { name: 'Name', size: 'Größe', time: 'Geändert' }[b.dataset.order];
      b.innerHTML =
        term +
        (order === b.dataset.order
          ? icon(reverse !== (order === 'name') ? 'chevron-up' : 'chevron-down', 13)
          : '');
    }
    const left = list.scrollLeft,
      tops = new Map($$('.column[data-in]', list).map((c) => [now(c.dataset.in), c.scrollTop]));
    list.classList.toggle('columns', finder);
    list.innerHTML =
      (finder && columns(way)) ||
      rows
        .map(
          (f) => `<div class="file-row" data-file="${esc(f.path)}">
      <button class="entry" data-do="entry" title="${esc(f.path)}" ${drags(f.path)}>${fileSymbol(f)}<span>${esc(leaf(f.path))}${q ? '<small>' + esc(parent(f.path)) + '</small>' : ''}</span></button>
      <span>${esc(formatDate(f.time))}</span><span>${f.type === 'dir' ? '–' : bytes(size(f))}</span>
      ${btn('more', 'ellipsis', 'Aktionen für ' + leaf(f.path))}</div>`,
        )
        .join('') ||
      `<div class="empty">${icon(q ? 'search' : trash ? 'trash-2' : 'folder-open', 38)}<strong>${q ? 'Keine Treffer' : trash ? 'Der Papierkorb ist leer.' : 'Dieser Ordner ist leer.'}</strong>${!trash && !q ? '<p>Ziehe Dateien hierher oder lege ein Dokument an.</p><button class="button" data-do="create">Neues Dokument</button>' : ''}</div>`;
    if (finder) {
      const place = dir + '|' + chosen;
      for (const c of $$('.column[data-in]', list)) {
        c.scrollTop = tops.get(c.dataset.in) || 0;
        const row = shown !== place && $('[aria-current]', c)?.parentNode;
        if (row && row.offsetTop < c.scrollTop) c.scrollTop = row.offsetTop;
        if (row && row.offsetTop + row.offsetHeight > c.scrollTop + c.clientHeight)
          c.scrollTop = row.offsetTop + row.offsetHeight - c.clientHeight;
      }
      list.scrollLeft = shown === place ? left : list.scrollWidth;
      shown = place;
    } else shown = '';
    $('.lib-status', w.body).textContent =
      plural(rows.length, 'Objekt', 'Objekte') + ' · ' + bytes(rows.reduce((n, f) => n + size(f), 0));
    if (held)
      (rowOf(near.find(rowOf))?.firstElementChild || $('button', list) || w.node).focus({
        preventScroll: true,
      });
  }
  const action = (b, e) =>
    safe(async () => {
      const k = b.dataset.do;
      if (e.detail > 1 && b.closest('.columns')) return;
      if (k === 'list' || k === 'columns') os.configure({ columns: k === 'columns' });
      // The Enter key opens the chosen file. A double click does so below.
      if (k === 'pick') pick((first = b.parentNode.dataset.file), 'normal', !e.detail);
      if (k === 'side') w.node.classList.toggle('collapsed');
      if (k === 'back' && nav.length) {
        forward.push(dir);
        open(nav.pop(), 'back');
      }
      if (k === 'forward' && forward.length) {
        nav.push(dir);
        open(forward.pop(), 'forward');
      }
      if (k === 'backup') os.launch('transfer');
      if (k === 'sites')
        menu(
          b,
          folders.map(([p, n, i]) => [n, i, () => open(p), '', dir === p]),
          'Orte',
          'right',
        );
      if (k === 'new' || k === 'add') newItems(b);
      if (k === 'create') return os.newText(dir);
      if (k === 'view')
        menu(
          b,
          [
            ['name', 'Name'],
            ['time', 'Änderung'],
            ['size', 'Größe'],
          ].map(([key, title]) => [title, 'arrow-down-wide-narrow', () => sort(key), '', order === key]),
          'Sortieren',
          'right',
        );
      if (k === 'purge') {
        const version = fs.version;
        if (
          await confirmAction(
            'Papierkorb leeren?',
            'Alle ' + fs.list(TRASH).length + ' Einträge und deren Inhalte werden endgültig entfernt.',
            'Papierkorb leeren',
            true,
          )
        ) {
          if (fs.version !== version) throw Error('Der Inhalt hat sich geändert. Prüfe ihn vor dem Löschen.');
          await fs.change((map) => {
            if (fs.version !== version)
              throw Error('Der Inhalt hat sich geändert. Prüfe ihn vor dem Löschen.');
            for (const k of map.keys()) if (k !== TRASH && isUnder(k, TRASH)) map.delete(k);
          });
        }
      }
      if (['entry', 'more'].includes(k)) {
        const path = b.closest('[data-file]').dataset.file;
        if (k === 'more' || isUnder(path, TRASH)) return fileActions(path, b);
        if (fs.get(path)?.type === 'dir') open(path);
        else os.openFile(path);
      }
    });
  function sort(key) {
    reverse = order === key ? !reverse : false;
    order = key;
    render();
  }
  delegate(w.tools, 'click', '[data-do]', action);
  delegate(w.body, 'click', '[data-do]', action);
  delegate(w.body, 'click', '[data-dir]', (b) => open(b.dataset.dir));
  delegate(w.body, 'click', '[data-order]', (b) => sort(b.dataset.order));
  // The first click may scroll the columns, so the second one can land anywhere in the list.
  on(list, 'click', (e) => {
    if (e.detail < 2) first = '';
  });
  on(list, 'dblclick', () => {
    if (first && first === chosen && !isUnder(chosen, TRASH)) safe(() => os.openFile(chosen));
  });
  delegate(list, 'contextmenu', '[data-file]', (b, e) => {
    e.preventDefault();
    fileActions(b.dataset.file, { x: e.clientX, y: e.clientY, owner: $('button', b) });
  });
  delegate(list, 'keydown', '.column-row', (row, e) => {
    const column = row.parentNode,
      { file } = row.dataset;
    const next = {
      ArrowDown: () => row.nextElementSibling,
      ArrowUp: () => row.previousElementSibling,
      ArrowLeft: () => $('[aria-current]', column.previousElementSibling || el('i'))?.parentNode,
      ArrowRight: () => $$('.column[data-in]', list).find((c) => c.dataset.in === file)?.firstElementChild,
    }[e.key];
    if (!next || e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    const target = next()?.dataset.file;
    if (target) pick(target, 'keys');
  });
  for (const input of [search, small])
    input.oninput = () => {
      search.value = small.value = input.value;
      render();
    };
  // The folder under the pointer: a row, else the column, else the folder that is open.
  function target(e) {
    const row = e.target.closest('.column-row, .file-row');
    const node = (fs.get(row?.dataset.file)?.type === 'dir' && row) || e.target.closest('[data-in]') || list;
    return { node, into: node.dataset.file || node.dataset.in || dir };
  }
  const accepts = (e, into, path = dragged) =>
    e.dataTransfer.types.includes(dragType) &&
    !isUnder(into, TRASH) &&
    into !== parent(path) &&
    !isUnder(into, path);
  let lit = null;
  function light(node) {
    if (lit !== node) lit?.classList.remove('drag-over');
    node?.classList.add('drag-over');
    lit = node;
  }
  delegate(list, 'dragstart', '.entry', (b, e) => {
    dragged = b.closest('[data-file]').dataset.file;
    e.dataTransfer.setData(dragType, dragged);
    e.dataTransfer.effectAllowed = 'move';
  });
  on(list, 'dragend', () => {
    dragged = '';
    light(null);
  });
  on(list, 'dragover', (e) => {
    const outside = e.dataTransfer.types.includes('Files'),
      { node, into } = target(e);
    if (!outside && !accepts(e, into)) return light(null);
    e.preventDefault();
    light(node);
  });
  on(list, 'dragleave', (e) => {
    if (!list.contains(e.relatedTarget)) light(null);
  });
  on(list, 'drop', (e) => {
    e.preventDefault();
    const { into } = target(e),
      path = e.dataTransfer.getData(dragType);
    light(null);
    if (e.dataTransfer.files.length) return safe(() => ingest(os, [...e.dataTransfer.files], into));
    if (accepts(e, into, path)) safe(async () => focusRow(await fs.move(path, join(into, leaf(path)))));
  });
  on(
    fs,
    'change',
    ({ detail: { moved } }) => {
      if (!moved) return render();
      const { from, to } = moved;
      render((path) => (isUnder(path, from) ? to + path.slice(from.length) : path));
    },
    w.signal,
  );
  on(os.events, 'prefs', () => render(), w.signal);
  w.signal.addEventListener('abort', () => URL.revokeObjectURL(picture));
  w.reopen = (o) => {
    if (o.path) open(o.path);
  };
  open(fs.get(args.path)?.type === 'dir' ? args.path : HOME, 'init');
}
export async function viewer(w, os) {
  const f = os.fs.get(w.path);
  if (!f) throw Error('Die Datei fehlt.');
  w.tools.innerHTML = btn('save', 'download', 'Datei herunterladen');
  $('button', w.tools).onclick = () => safe(() => exportItem(os.fs, w.path));
  w.body.classList.add('viewer');
  const mime = types[ext(w.path)] || f.mime;
  if (mime === 'application/zip' && f.data instanceof Blob) {
    const entries = unpack(new Uint8Array(await f.data.arrayBuffer()));
    w.body.innerHTML = `<div class="page"><h2>${esc(leaf(f.path))}</h2><button class="button primary">Archiv entpacken</button>
      <ul class="archive">${entries.map((e) => '<li>' + esc(e.name) + '</li>').join('')}</ul></div>`;
    $('button', w.body).onclick = () => safe(() => extract(os, f));
    return;
  }
  const tag = images.test(mime)
    ? 'img'
    : mime === 'application/pdf'
      ? 'object'
      : /^audio\//.test(mime)
        ? 'audio'
        : /^video\//.test(mime)
          ? 'video'
          : null;
  if (!tag) {
    w.body.innerHTML = `<div class="empty">${icon('file', 34)}<strong>${esc(leaf(f.path))}</strong><p>Für diesen Dateityp ist keine Vorschau verfügbar. Nutze den Download oben.</p></div>`;
    return;
  }
  const url = URL.createObjectURL(new Blob([f.data], { type: mime }));
  const node = el(tag);
  node.title = leaf(w.path);
  if (tag === 'object') {
    node.type = 'application/pdf';
    node.data = url;
    node.innerHTML = '<p>Die PDF-Vorschau ist hier nicht verfügbar. Verwende den Download oben.</p>';
  } else if (tag === 'img') {
    node.alt = leaf(w.path);
    node.src = url;
  } else {
    node.src = url;
    node.controls = true;
  }
  w.body.append(node);
  w.signal.addEventListener('abort', () => URL.revokeObjectURL(url));
}
