import { $, $$, esc, match, collate, on, delegate, plural, formatDate } from '../core/base.js';
import { groups } from '../catalog.js';
import { appIcon, icon, btn, link } from '../ui/icons.js';
import { menu, showDialog, showNotice, ask, safe } from '../ui/panels.js';
import { readSource } from '../core/sources.js';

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
      ? 'Öffnet auf ' + new URL(app.url).host + ' in einem eigenen Tab.'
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
    <div class="inline-actions">${app.page ? link(app.page, 'Webseite') : app.url && app.kind !== 'repo' ? link(app.url, 'Webseite') : ''}${app.repo ? link(app.repo, 'Quellcode', app.source ? 'git-branch' : 'github') : ''}</div>`,
    ok: null,
    cancel: null,
    setup(d, done) {
      const [label, , pin] = os.pinChoice(app) || [];
      $('.actions', d).innerHTML =
        `<button type="button" class="button" data-do="pin" ${label ? '' : 'hidden'}>${esc(label)}</button><button type="button" class="button primary" data-do="open">${external ? 'Im Tab starten' : 'Öffnen'}</button>`;
      $('[data-do=pin]', d).onclick = () => {
        done();
        pin();
      };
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
  repo: ['GitHub', 'github'],
};
export async function addSource(os) {
  if (os.prefs.sources.length >= 12) return showNotice('Es sind bereits zwölf Repositories eingehängt.');
  const source = await ask(
    'Repository einhängen',
    'Adresse eines Kontos oder Projekts',
    '',
    'Einhängen',
    readSource,
    '<p class="muted">Zum Beispiel github.com/name, gitlab.com/gruppe/projekt oder codeberg.org/name. Aurora fragt die Liste direkt beim Anbieter ab. Er sieht dabei deine IP-Adresse.</p>',
  );
  if (!source) return;
  os.configure({ sources: [...os.prefs.sources.filter((s) => s.url !== source.url), source] });
  os.events.dispatchEvent(new Event('catalog'));
  os.launch('library', { section: 'repo:' + source.url });
}
export function library(w, os, args) {
  w.node.classList.add('with-sidebar', 'library-window');
  w.body.classList.add('library');
  let view = os.prefs.list ? 'rows' : 'tiles',
    sort = os.prefs.sort || 'default';
  let section = 'all';
  const installed = () =>
    [...os.apps.values()].some((a) => ['installed', 'sample', 'local'].includes(a.kind));
  const mounted = (id) => os.prefs.sources.find((s) => id === 'repo:' + s.url);
  const sources = () => os.prefs.sources.map((s) => ['repo:' + s.url, [s.name, 'git-branch']]);
  const sectionName = (id) =>
    id === 'all' ? 'Programme' : mounted(id)?.name || librarySections[id]?.[0] || 'GitHub';
  const sidebarItem = ([id, [name, glyph]]) =>
    `<button data-section="${id}">${icon(glyph)}<span>${esc(name)}</span></button>`;
  w.tools.innerHTML = `${btn('side', 'panel-left', 'Seitenleiste ein- oder ausblenden')}<h1></h1>
   <div class="segment">${btn('tiles', 'layout-grid', 'Symbole')}${btn('rows', 'list', 'Liste')}</div>${btn('sort', 'arrow-down-wide-narrow', 'Sortieren')}
   <label class="search">${icon('search', 16)}<input type="search" autocomplete="off" placeholder="Suchen" aria-label="Programme durchsuchen"></label>`;
  const search = $('input', w.tools);
  w.body.innerHTML = `<aside class="sidebar" aria-label="Programme filtern">
   <nav>${Object.entries(librarySections).slice(0, 3).map(sidebarItem).join('')}
   <h3>Kategorien</h3>${Object.entries(groups).map(sidebarItem).join('')}
   <hr>${sidebarItem(['installed', librarySections.installed])}
   <h3>Repositories</h3>${sidebarItem(['repo', librarySections.repo])}<div class="sources"></div>
   <button data-do="source">${icon('plus')}<span>Einhängen …</span></button>
   </nav>
   <button class="add-app" data-do="add">${icon('plus-circle')} App hinzufügen</button></aside>
   <div class="libmain">
   <div class="narrow-search"><label class="search">${icon('search', 16)}<input type="search" placeholder="Programme durchsuchen" aria-label="Programme durchsuchen"></label>${btn('sort', 'arrow-down-wide-narrow', 'Sortieren')}</div>
   <div class="source-bar" hidden></div>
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
    // By address, because a project may also stand in the catalogue or in another source.
    const own = mounted(section) && new Set(mounted(section).items.map((i) => i.url.toLowerCase()));
    const items = findMatches(os, lastQuery).filter((a) => {
      if (keys) return keys.includes(a.id);
      if (section === 'repo') return a.kind === 'repo' && !a.source;
      // One tile per project. Two programs of the catalogue may share a repository.
      if (own) return own.delete(a.repo?.toLowerCase());
      if (section === 'installed') return ['local', 'installed', 'sample'].includes(a.kind);
      if (section === 'all') return !!lastQuery || a.kind !== 'repo';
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
    const held =
      w.body.contains(document.activeElement) &&
      document.activeElement.closest('.sources button, .source-bar button')?.dataset;
    const scrollTop = scroll.scrollTop;
    const source = mounted(section);
    if (section.startsWith('repo:') && !source) w.section = section = 'repo';
    const apps = getList();
    $('.sources', w.body).innerHTML = sources().map(sidebarItem).join('');
    const about = $('.source-bar', w.body);
    about.hidden = !section.startsWith('repo');
    about.innerHTML = source
      ? `<span>${esc(new URL(source.url).host)} · ${source.more ? 'die ersten ' : ''}${plural(source.items.length, 'Projekt', 'Projekte')} · Stand ${esc(formatDate(source.time))}</span>${btn('refresh', 'rotate-cw', 'Liste aktualisieren')}${btn('unmount', 'x', 'Aushängen')}`
      : `<span>Eigene Projekte auf GitHub</span>${btn('source', 'plus', 'Repository einhängen')}`;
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
      <p>${lastQuery ? 'Ändere die Suche oder sieh in allen Programmen nach.' : section === 'pins' ? 'Lege ein Programm über sein Menü ' + (os.wm.narrow ? 'auf den Home-Bildschirm.' : 'ins Dock.') : 'Öffne ein Programm, um es hier wiederzufinden.'}</p>
      <button class="button" data-section="all">Alle Programme</button></div>`;
    $('.lib-status span', w.body).textContent =
      section.startsWith('repo')
        ? plural(apps.length, 'Projekt', 'Projekte')
        : plural(apps.length, 'Programm', 'Programme');
    $('.lib-status label', w.body).hidden = view === 'rows';
    scroll.scrollTop = reset ? 0 : scrollTop;
    if (held)
      $$('.sources button, .source-bar button', w.body)
        .find((b) => b.dataset.section === held.section && b.dataset.do === held.do)
        ?.focus({ preventScroll: true });
    if (focus)
      $$('[data-launch]', grid)
        .find((b) => b.dataset.launch === focus)
        ?.focus({ preventScroll: true });
  }
  function select(id, query = '') {
    if (id === 'more') return;
    // Published links still name the former group of project pages.
    if (id === 'page') id = 'repo';
    if (Object.hasOwn(librarySections, id) || mounted(id)) section = id;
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
    if (act === 'source') safe(() => addSource(os));
    if (act === 'refresh')
      safe(async () => {
        const { url } = mounted(section);
        b.disabled = true;
        try {
          const fresh = await readSource(url);
          os.configure({ sources: os.prefs.sources.map((s) => (s.url === url ? fresh : s)) });
          os.events.dispatchEvent(new Event('catalog'));
          showNotice('Liste aktualisiert.');
        } finally {
          b.disabled = false;
          // A disabled button gives up the keyboard focus.
          if (document.activeElement === document.body)
            $('[data-do=refresh]', w.body)?.focus({ preventScroll: true });
        }
      });
    if (act === 'unmount') {
      const source = mounted(section),
        { sources, pins, quick, history, groups } = os.prefs;
      const set = (values) => {
        os.configure(values);
        os.events.dispatchEvent(new Event('catalog'));
      };
      select('repo');
      set({ sources: sources.filter((s) => s !== source) });
      // Back to its place in the current list. Another tab may have changed that meanwhile.
      const undo = () => {
        const list = os.prefs.sources.toSpliced(sources.indexOf(source), 0, source);
        set({ sources: list, pins, quick, history, groups });
      };
      showNotice('„' + source.name + '“ ist ausgehängt.', undo);
    }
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
            .concat(sources())
            .map(([id, [title, symbol]]) => [title, symbol, () => select(id), '', section === id]),
          null,
          ['Repository einhängen …', 'plus', () => addSource(os)],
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
