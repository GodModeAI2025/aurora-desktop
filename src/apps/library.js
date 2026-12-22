import { $, $$, esc, match, collate, on, delegate, plural } from '../core/base.js';
import { groups, docked } from '../catalog.js';
import { appIcon, icon, btn, link } from '../ui/icons.js';
import { menu, showDialog, safe } from '../ui/panels.js';

export function findMatches(os, query = '') {
  return Array.from(os.apps.values()).filter((app) =>
    match([app.name, app.id, app.description, groups[app.group]?.[0]].join(' '), query),
  );
}
export function attachAppActions(node, os, signal) {
  delegate(node, 'click', '[data-launch]', (b) => safe(() => os.launch(b.dataset.launch)), signal);
  delegate(
    node,
    'contextmenu',
    '[data-launch]',
    (b, e) => {
      e.preventDefault();
      e.stopPropagation();
      os.appMenu(os.apps.get(b.dataset.launch), { x: e.clientX, y: e.clientY });
    },
    signal,
  );
  delegate(
    node,
    'keydown',
    '[data-launch]',
    (b, e) => {
      if (e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey)) {
        e.preventDefault();
        os.appMenu(os.apps.get(b.dataset.launch), b);
      }
    },
    signal,
  );
}
export function programDetails(os, app) {
  const label = os.kindName(app);
  const external = app.features.includes('tab');
  const more =
    app.kind === 'repo'
      ? 'Dieses Projekt hat keine eigene Webseite. Es öffnet auf GitHub.'
      : app.kind === 'installed' || app.kind === 'sample'
        ? 'Öffnet in einem abgeschirmten App-Fenster. Nur einzeln ausgewählte Dateien sind über die Dateiauswahl erreichbar.'
        : external
          ? 'Die Anwendung erlaubt ausschließlich den Start in einem eigenen Tab.'
          : app.local
            ? 'Diese Ausgabe startet eine lokale Kopie. Bestehende Daten der Webseite können in einem anderen Browserspeicher liegen.'
            : app.url
              ? 'Lädt die veröffentlichte Projektseite beim Start. Für die eigenen Daten, Gerätefreigaben und Exporte ist diese Anwendung zuständig.'
              : 'Arbeitet mit dem lokalen Speicher von Aurora.';
  return showDialog({
    title: 'Programminformationen',
    large: false,
    body: `<div class="detail-title">${appIcon(app)}<div><h3>${esc(app.name)}</h3><span class="muted">${esc(label)}</span></div></div>
    <p>${esc(app.description)}</p><p class="muted">${esc(more)}</p>
    <div class="inline-actions">${app.url && app.kind !== 'repo' ? link(app.url, 'Webseite') : ''}${app.repo ? link(app.repo, 'Quellcode', 'github') : ''}</div>`,
    ok: null,
    cancel: null,
    setup(d, done) {
      $('.actions', d).innerHTML =
        `<button type="button" class="button" data-do="pin">${os.isPinned(app) ? 'Aus dem Dock lösen' : 'Ins Dock legen'}</button><button type="button" class="button primary" data-do="open">${external ? 'Im Tab starten' : 'Öffnen'}</button>`;
      $('[data-do=pin]', d).onclick = () => {
        done();
        os.pin(app);
      };
      $('[data-do=pin]', d).hidden = docked.includes(app.id);
      $('[data-do=open]', d).onclick = () => {
        done();
        safe(() => os.launch(app.id));
      };
    },
  });
}
const librarySections = {
  all: ['Alle Programme', 'layout-grid'],
  pins: ['Favoriten', 'star'],
  recent: ['Zuletzt benutzt', 'history'],
  ...groups,
  installed: ['Hinzugefügt', 'package-open'],
  page: ['Projektseiten', 'globe'],
  repo: ['Repositories', 'git-branch'],
};
export function library(w, os, args) {
  w.node.classList.add('with-sidebar', 'library-window');
  w.body.classList.add('library');
  let view = os.prefs.list ? 'rows' : 'tiles',
    sort = os.prefs.sort || 'default';
  let section = 'all';
  const installed = () =>
    [...os.apps.values()].some((a) => ['installed', 'sample', 'local'].includes(a.kind));
  const sectionName = (id) => (id === 'all' ? 'Programme' : librarySections[id][0]);
  const sidebarItem = ([id, [name, glyph]]) =>
    `<button data-section="${id}">${icon(glyph)}<span>${esc(name)}</span></button>`;
  w.tools.innerHTML = `${btn('side', 'panel-left', 'Seitenleiste ein- oder ausblenden')}<h1></h1>
   <div class="segment">${btn('tiles', 'layout-grid', 'Symbole')}${btn('rows', 'list', 'Liste')}</div>${btn('sort', 'arrow-down-wide-narrow', 'Sortieren')}
   <label class="search">${icon('search', 16)}<input type="search" autocomplete="off" placeholder="Suchen" aria-label="Programme durchsuchen"></label>`;
  const search = $('input', w.tools);
  w.body.innerHTML = `<aside class="sidebar" aria-label="Programme filtern">
   <nav>${Object.entries(librarySections).slice(0, 3).map(sidebarItem).join('')}
   <h3>Kategorien</h3>${Object.entries(groups).map(sidebarItem).join('')}
   <hr>${Object.entries(librarySections).slice(-3).map(sidebarItem).join('')}
   </nav>
   <button class="add-app" data-do="add">${icon('plus-circle')} App hinzufügen</button></aside>
   <div class="libmain">
   <div class="narrow-search"><label class="search">${icon('search', 16)}<input type="search" placeholder="Programme durchsuchen" aria-label="Programme durchsuchen"></label>${btn('sort', 'arrow-down-wide-narrow', 'Sortieren')}</div>
   <div class="program-scroll"><div class="programmes"></div></div>
   <footer class="lib-status"><span aria-live="polite"></span><label>${icon('grid-3x3', 13)}<input type="range" min="42" max="82" step="2" aria-label="Symbolgröße">${icon('layout-grid', 16)}</label></footer>
   <nav class="mini-tabs">${[
     ['all', 'Apps', 'layout-grid'],
     ['pins', 'Favoriten', 'star'],
     ['recent', 'Zuletzt', 'history'],
     ['more', 'Mehr', 'ellipsis'],
   ]
     .map(([id, t, s]) => `<button data-section="${id}">${icon(s, 21)}${t}</button>`)
     .join('')}</nav></div>`;
  const mobile = $('input[type=search]', w.body),
    size = $('input[type=range]', w.body);
  const grid = $('.programmes', w.body),
    scroll = grid.parentNode;
  let lastQuery = '';
  function updateSize() {
    grid.style.setProperty('--icon-size', size.value + 'px');
    grid.style.setProperty('--column', Number(size.value) + 53 + 'px');
  }
  size.value = os.prefs.iconSize;
  updateSize();
  size.oninput = updateSize;
  size.onchange = () => os.configure({ iconSize: Number(size.value) });
  const getList = () => {
    const keys = section === 'pins' ? os.prefs.pins : section === 'recent' ? os.prefs.history : null;
    const items = findMatches(os, lastQuery).filter((a) => {
      if (keys) return keys.includes(a.id);
      if (['page', 'repo'].includes(section)) return a.kind === section;
      if (section === 'installed') return ['local', 'installed', 'sample'].includes(a.kind);
      if (section === 'all') return !!lastQuery || !['page', 'repo'].includes(a.kind);
      return section === a.group;
    });
    if (sort === 'name') items.sort((a, b) => collate(a.name, b.name));
    else if (sort === 'group')
      items.sort(
        (a, b) => collate(groups[a.group]?.[0] || '', groups[b.group]?.[0] || '') || collate(a.name, b.name),
      );
    else if (keys) items.sort((a, b) => keys.indexOf(a.id) - keys.indexOf(b.id));
    else items.sort((a, b) => Number(a.kind === 'builtin') - Number(b.kind === 'builtin'));
    return items;
  };
  function render(reset = false) {
    const focus = document.activeElement?.dataset.launch;
    const scrollTop = scroll.scrollTop;
    const apps = getList();
    const item = sectionName(section);
    if (w.title !== item) w.rename(item);
    $('h1', w.tools).textContent = item;
    $('[data-section=installed]', w.body).hidden = !installed();
    for (const node of $$('[data-section]', w.body)) {
      const id = node.dataset.section;
      node.setAttribute(
        'aria-pressed',
        String(id === section || (id === 'more' && !['all', 'pins', 'recent'].includes(section))),
      );
    }
    for (const b of $$('.segment button', w.tools))
      b.setAttribute('aria-pressed', String(view === b.dataset.do));
    grid.className = 'programmes ' + view;
    grid.innerHTML = apps
      .map((a) => {
        const tag = a.features.includes('tab') ? icon('external-link', 12) : '';
        const tooltip = a.name + ' · ' + a.description;
        return `<div class="app-cell">
        <button class="app-open" draggable="true" data-launch="${esc(a.id)}" aria-label="${esc(a.name)}${tag ? ' im Tab' : ''}" title="${esc(tooltip)}">
        ${appIcon(a)}<span class="app-caption">${esc(a.name)} ${tag}</span><span class="app-kind">${esc(os.kindName(a))}</span></button>
        ${btn('info', 'ellipsis', 'Mehr zu ' + a.name, 'data-for="' + esc(a.id) + '"')}</div>`;
      })
      .join('');
    if (!apps.length)
      grid.innerHTML = `<div class="empty">${icon(lastQuery ? 'search' : 'star', 36)}<strong>${lastQuery ? 'Keine passenden Programme' : 'Noch keine Einträge'}</strong>
      <p>${lastQuery ? 'Ändere die Suche oder sieh in allen Programmen nach.' : section === 'pins' ? 'Lege ein Programm über sein Menü ins Dock.' : 'Öffne ein Programm, um es hier wiederzufinden.'}</p>
      <button class="button" data-section="all">Alle Programme</button></div>`;
    $('.lib-status span', w.body).textContent =
      section === 'page'
        ? plural(apps.length, 'Projektseite', 'Projektseiten')
        : section === 'repo'
          ? plural(apps.length, 'Repository', 'Repositories')
          : plural(apps.length, 'Programm', 'Programme');
    $('.lib-status label', w.body).hidden = view === 'rows';
    scroll.scrollTop = reset ? 0 : scrollTop;
    if (focus)
      $$('[data-launch]', grid)
        .find((b) => b.dataset.launch === focus)
        ?.focus({ preventScroll: true });
  }
  function select(id, query = '') {
    if (id === 'more') return;
    if (Object.hasOwn(librarySections, id)) section = id;
    w.section = section;
    lastQuery = search.value = mobile.value = query;
    render(true);
  }
  function sorting(b) {
    menu(
      b,
      [
        ...Object.entries({ default: 'Empfohlen', name: 'Name', group: 'Kategorie' }).map(([id, t]) => [
          t,
          'arrow-down-wide-narrow',
          () => {
            sort = id;
            os.configure({ sort });
            render(true);
          },
          '',
          sort === id,
        ]),
        null,
        ...['tiles', 'rows'].map((id) => [
          id === 'tiles' ? 'Symbole' : 'Liste',
          id === 'tiles' ? 'layout-grid' : 'list',
          () => {
            view = id;
            os.configure({ list: id === 'rows' });
            render();
          },
          '',
          view === id,
        ]),
      ],
      'Sortierung',
      'right',
      true,
    );
  }
  function action(b) {
    const act = b.dataset.do;
    if (act === 'side') w.node.classList.toggle('collapsed');
    if (act === 'sort') sorting(b);
    if (act === 'rows' || act === 'tiles') {
      view = act;
      os.configure({ list: view === 'rows' });
      render();
    }
    if (act === 'add') os.launch('install');
    if (act === 'info') os.appMenu(os.apps.get(b.dataset.for), b);
  }
  delegate(w.tools, 'click', '[data-do]', action);
  delegate(w.body, 'click', '[data-do]', action);
  delegate(w.body, 'click', '[data-section]', (b) => {
    const id = b.dataset.section;
    if (id === 'more')
      menu(
        b,
        [
          ...Object.entries(librarySections)
            .slice(3)
            .filter(([id]) => id !== 'installed' || installed())
            .map(([id, [title, symbol]]) => [title, symbol, () => select(id), '', section === id]),
          null,
          ['App hinzufügen', 'plus', () => os.launch('install')],
        ],
        'Kategorien',
        'right',
        true,
      );
    else select(id);
  });
  for (const field of [search, mobile]) {
    field.oninput = () => {
      lastQuery = search.value = mobile.value = field.value;
      render(true);
    };
    field.onkeydown = (e) => {
      if (e.key === 'Enter' || e.key === 'ArrowDown') {
        e.preventDefault();
        const b = $('[data-launch]', grid);
        if (b) {
          if (e.key === 'Enter') b.click();
          else b.focus();
        }
      }
    };
  }
  delegate(grid, 'keydown', '[data-launch]', (b, e) => {
    if (!e.key.startsWith('Arrow')) return;
    const list = $$('[data-launch]', grid),
      n = list.indexOf(b);
    const cols = view === 'rows' ? 1 : getComputedStyle(grid).gridTemplateColumns.split(' ').length;
    const d = { ArrowLeft: -1, ArrowRight: 1, ArrowDown: cols, ArrowUp: -cols }[e.key];
    e.preventDefault();
    list[n + d]?.focus();
  });
  attachAppActions(grid, os, w.signal);
  w.reopen = (a) => {
    if (a.section || a.query != null) select(a.section || 'all', a.query || '');
  };
  w.refresh = () => render();
  on(os.events, 'catalog', () => render(), w.signal);
  on(
    os.events,
    'prefs',
    () => {
      view = os.prefs.list ? 'rows' : 'tiles';
      sort = os.prefs.sort;
      size.value = os.prefs.iconSize;
      updateSize();
      render();
    },
    w.signal,
  );
  select(args.section || 'all', args.query || '');
}
