import { $, $$, el, esc, on, delegate, jsonPut, formatDate, choose, match, clamp } from '../core/base.js';
import { github, docked, phoneDock, phoneApps } from '../catalog.js';
import { TRASH, HOME, DESK, leaf, isUnder, checkName } from '../core/volume.js';
import { appIcon, icon, btn, link, folderArt, trashIcon } from './icons.js';
import { menu, showDialog, popup, hidePopup, popupOpen, showNotice, ask, safe } from './panels.js';
import { layouts, layoutKeys, monitorPanel } from './layouts.js';
import { findMatches } from '../apps/library.js';
import { calculate, formatNumber } from '../apps/calculator.js';
import { photo } from 'aurora:assets';

export function initShell(os) {
  const wm = os.wm;
  document.documentElement.style.setProperty('--lake', 'url("' + photo + '")');
  const bar = $('#system'),
    dock = $('#dock'),
    desk = $('#shortcuts'),
    stage = $('#stage');
  bar.innerHTML = `<nav class="system-left" aria-label="Schreibtischmenüs">
    ${btn('aurora', 'aurora', 'Aurora Desktop')}
    <button class="front-name" data-do="app">Aurora</button>
    <button data-do="file">Ablage</button><button data-do="view">Darstellung</button>
    <button data-do="go">Gehe zu</button><button data-do="window">Fenster</button>
    <button data-do="help">Hilfe</button>
    </nav>
    <nav class="system-right" aria-label="Status und Steuerung">
    ${link(github + 'aurora-desktop', 'Aurora Desktop auf GitHub', 'github', false)}
    <button type="button" data-do="monitors" hidden></button>
    ${btn('spaces', 'panels-top-left', 'Fensterübersicht')}
    ${btn('network', 'wifi', 'Verbindungsstatus')}
    ${btn('spot', 'search', 'Suche (Alt + K)')}
    ${btn('center', 'sliders-horizontal', 'Kontrollzentrum')}
    <button type="button" data-do="clock" aria-label="Kalender"></button></nav>`;
  const act = (id, fn) => $$('[data-do="' + id + '"]', bar).forEach((b) => (b.onclick = () => fn(b)));
  const open = (id) => () => os.launch(id);
  const titleMenu = (id, make) => act(id, (b) => menu(b, make(), b.textContent || 'Aurora', 'left', true));
  const about = () => os.launch('help', { section: 'about' });
  const showHelp = () => os.launch('help', { section: 'guide' });
  const settings = () => os.launch('settings');
  const newFile = () => os.newText();
  const spaceList = () =>
    os.prefs.spaces.map((label, i) => [
      label,
      'panels-top-left',
      () => wm.switchTo(i),
      '⌥ ' + (i + 1),
      wm.space === i,
    ]);
  const topItem = () => wm.front;
  const showLast = () => wm.restore();
  const saveState = (os.saveLayout = () => {
    if (!wm.stack(null).length) {
      showNotice('Öffne zuerst ein Programm.');
      return;
    }
    const snapshot = wm.snapshot();
    if (!jsonPut(os.monitors.slot('layout'), snapshot)) {
      showNotice('Der Arbeitsstand konnte nicht gesichert werden.');
      return;
    }
    os.layout = snapshot;
    showNotice('Fensteranordnung gesichert. App-Inhalte bitte in der jeweiligen App speichern.');
  });
  function fullscreen() {
    if (document.fullscreenElement) return document.exitFullscreen();
    if (document.documentElement.requestFullscreen) return document.documentElement.requestFullscreen();
    showNotice('Verwende die Vollbildfunktion deines Browsers.');
  }
  titleMenu('aurora', () => [
    ['Über Aurora', 'aurora', about],
    ['Einstellungen …', 'settings', settings],
    ['Browser testen', 'badge-check', () => os.launch('help', { section: 'test' })],
    null,
    ['Programme', 'layout-grid', open('library')],
    ['Suche …', 'search', () => spotlight(os), '⌥ K'],
    ['Datensicherung …', 'archive', open('transfer')],
    ['App installieren …', 'package-plus', open('install')],
    null,
    [document.fullscreenElement ? 'Vollbild verlassen' : 'Vollbild', 'maximize', fullscreen],
    ['Handbuch', 'book-open', showHelp],
    [
      'Quellcode auf GitHub',
      'github',
      () => window.open(github + 'aurora-desktop', '_blank', 'noopener,noreferrer'),
    ],
  ]);
  titleMenu('app', () => {
    const w = topItem();
    return w
      ? [
          ...os.appChoices(w.app, w),
          null,
          ['Minimieren', 'minus', () => wm.minimize(w), '⌥ M'],
          ['Schließen', 'x', () => wm.close(w)],
        ]
      : [
          ['Programme öffnen', 'layout-grid', open('library')],
          ['Schreibtisch einrichten', 'settings', settings],
        ];
  });
  const dir = () =>
    wm.front?.app.id === 'files' && wm.front.path && !isUnder(wm.front.path, TRASH) ? wm.front.path : HOME;
  const importFiles = async () => {
    const d = dir();
    const files = await choose('', true);
    if (files.length) {
      await os.importFiles(files, d);
      os.launch('files', { path: d });
    }
  };
  async function folder() {
    const where = dir(),
      n = await ask('Neuer Ordner', 'Name in ' + where, 'Neuer Ordner', 'Anlegen', checkName);
    if (n) {
      await os.fs.create(where, n);
      os.launch('files', { path: where });
    }
  }
  titleMenu('file', () => {
    const w = topItem();
    return [
      ['Neues Dokument', 'file-plus', () => os.newText(dir()), '⌥ N'],
      ['Neuer Ordner …', 'folder-plus', folder],
      ['Dateien öffnen', 'folder-open', open('files')],
      ['Dateien importieren …', 'import', importFiles],
      !!w?.path && ['Exportieren', 'download', () => os.download(w.path)],
      null,
      ['App hinzufügen …', 'package-plus', open('install')],
      ['Datensicherung …', 'archive', open('transfer')],
      null,
      ['Fenster schließen', 'x', w && (() => wm.close(w))],
    ];
  });
  titleMenu('view', () => [
    ['Fensterübersicht', 'layout-dashboard', () => wm.overview(), '⌥ ↑'],
    [
      wm.stack().some((w) => !w.minimized) ? 'Schreibtisch zeigen' : 'Fenster zurückholen',
      'monitor',
      () => wm.reveal(),
      '⌥ D',
    ],
    ['Fenster anordnen', 'columns-2', () => wm.arrange()],
    ['Monitore …', 'monitor', () => monitorPanel(os, $('[data-do=view]', bar))],
    null,
    ['Größere Schrift', 'type', () => os.configure({ large: !os.prefs.large }), '', os.prefs.large],
    ['Hintergrund …', 'image', settings],
    [
      'Symbole anzeigen',
      'folder',
      () => os.configure({ hideFiles: !os.prefs.hideFiles }),
      '',
      !os.prefs.hideFiles,
    ],
    null,
    [document.fullscreenElement ? 'Vollbild verlassen' : 'Vollbild', 'maximize', fullscreen],
  ]);
  titleMenu('go', () => [
    ['Programme', 'layout-grid', open('library')],
    ['Dokumente', 'folder', () => os.launch('files', { path: HOME })],
    ['Downloads', 'arrow-down-to-line', () => os.launch('files', { path: '/Downloads' })],
    ['Papierkorb', 'trash-2', () => os.launch('files', { path: TRASH })],
    ['Terminal', 'terminal', open('terminal')],
    null,
    ...spaceList(),
    null,
    ['Repositories', 'git-branch', () => os.launch('library', { section: 'repo' })],
  ]);
  titleMenu('window', () => {
    const w = topItem();
    return [
      ['Minimieren', 'minus', w && (() => wm.minimize(w)), '⌥ M'],
      ['Fenster wechseln', 'panels-top-left', () => wm.cycle(), '⌥ J'],
      ['Nebeneinander', 'columns-2', () => wm.arrange()],
      ['Anordnen …', 'layout-grid', w && !wm.narrow && (() => layouts(wm, w, $('[data-do=window]', bar)))],
      ['Auf nächsten Monitor', 'monitor-up', w && (() => os.monitors.next(w)), '⇧⌥ N'],
      ['Übersicht', 'layout-dashboard', () => wm.overview(), '⌥ ↑'],
      null,
      ['Anordnung sichern', 'save', saveState],
      ['Gesicherte Anordnung öffnen', 'layout-template', os.layout && (() => wm.restore(os.layout))],
      ['Letzte Sitzung öffnen', 'history', wm.last?.windows?.length && showLast],
      null,
      ...wm
        .stack()
        .map((v) => [
          v.title + (v.minimized ? ' · minimiert' : ''),
          'app-window',
          () => wm.activate(v, true),
          '',
          w === v,
        ]),
      ['Alle Fenster schließen …', 'x', wm.stack().length && (() => wm.closeAll())],
    ];
  });
  titleMenu('help', () => [
    ['Handbuch', 'book-open', showHelp],
    ['WebMCP verwenden', 'waypoints', () => os.launch('help', { section: 'mcp' })],
    ['Browser testen', 'badge-check', () => os.launch('help', { section: 'test' })],
    ['Datenschutz', 'shield-check', () => os.launch('help', { section: 'privacy' })],
    ['Lizenzen', 'scale', () => os.launch('help', { section: 'licenses' })],
  ]);
  act('monitors', (b) => monitorPanel(os, b));
  act('spaces', () => wm.overview());
  act('spot', () => spotlight(os));
  act('clock', (b) => calendar(b, os));
  act('center', (b) => controlPanel(b, os, fullscreen, saveState));
  const networkLabel = () => (navigator.onLine ? 'Browser ist online' : 'Browser ist offline');
  act('network', (b) =>
    popup(
      b,
      `<h3>${esc(networkLabel())}</h3>
    <p>${os.local ? 'Lokale Apps können ohne Internet starten.' : 'Web-Apps werden beim Öffnen von GitHub Pages geladen.'} Der Browserstatus sagt nichts darüber aus, ob eine bestimmte Seite erreichbar ist.</p><button class="button" data-check>Browser testen</button>`,
      { label: 'Netzwerk', align: 'right', toggle: true },
    )
      ?.querySelector('[data-check]')
      .addEventListener('click', () => os.launch('help', { section: 'test' })),
  );
  function updateTime() {
    const time = $('[data-do=clock]', bar),
      now = new Date();
    time.innerHTML =
      '<span>' +
      esc(formatDate(now, { weekday: 'short', day: 'numeric', month: 'short' })) +
      '</span> ' +
      esc(
        formatDate(now, {
          hour: '2-digit',
          minute: '2-digit',
          ...(os.prefs.showTime ? {} : { second: '2-digit' }),
        }),
      );
    time.title = formatDate(now, { dateStyle: 'full' });
    time.setAttribute('aria-label', 'Kalender · ' + time.textContent);
    const n = $('[data-do=network]', bar);
    n.innerHTML = icon(navigator.onLine ? 'wifi' : 'wifi-off', 18, 2.1);
    n.setAttribute('aria-label', networkLabel());
    n.title = networkLabel();
  }
  updateTime();
  setInterval(updateTime, 1000);
  on(window, 'online', updateTime);
  on(window, 'offline', updateTime);
  os.updateTitle = () => {
    $('.front-name', bar).textContent = wm.front?.app.name || 'Aurora';
    const { n } = os.monitors,
      several = n > 1 || os.monitors.peers.size > 0,
      screen = $('[data-do=monitors]', bar);
    document.title =
      (wm.front?.title ? wm.front.title + ' – ' : '') + 'Aurora Desktop' + (several ? ' · Monitor ' + n : '');
    if (screen.dataset.n !== String(several && n)) {
      screen.dataset.n = several && n;
      screen.hidden = !several;
      screen.title = 'Monitor ' + n + ' · Monitore verwalten';
      screen.setAttribute('aria-label', screen.title);
      screen.innerHTML = icon('monitor', 17) + n;
    }
    const b = $('[data-do=spaces]', bar);
    b.title = os.prefs.spaces[wm.space] + ' · Fensterübersicht';
    b.setAttribute('aria-label', b.title);
  };
  const homebar = $('#homebar');
  let hold, from, done;
  on(homebar, 'pointerdown', (e) => {
    from = e.clientY;
    done = false;
    homebar.setPointerCapture(e.pointerId);
    clearTimeout(hold);
    hold = setTimeout(() => {
      done = true;
      if (!wm.showing) wm.overview();
    }, 420);
  });
  on(homebar, 'pointercancel', () => clearTimeout(hold));
  on(homebar, 'pointerup', (e) => {
    clearTimeout(hold);
    if (done || from - e.clientY < 20) return;
    done = true;
    wm.home();
  });
  // A swipe ends without a click in some browsers. The keyboard sends one without a press.
  on(homebar, 'click', (e) => {
    if (!done || !e.detail) wm.home();
  });
  on(homebar, 'contextmenu', (e) => e.preventDefault());
  let drawn = '';
  function homePages(items) {
    const style = getComputedStyle(desk),
      room = desk.clientHeight - parseFloat(style.paddingTop) - parseFloat(style.paddingBottom) - 44;
    const cols = clamp(Math.floor(desk.clientWidth / 84), 4, 8),
      rows = clamp(Math.floor(room / 92), 1, 7);
    const pages = [];
    for (let i = 0; i < items.length; i += cols * rows) pages.push(items.slice(i, i + cols * rows));
    desk.style.setProperty('--cols', cols);
    desk.style.setProperty('--rows', rows);
    return `<div class="pages" tabindex="-1">${pages.map((p) => `<div class="page">${p.join('')}</div>`).join('')}</div>
      <div class="page-dots" aria-hidden="true">${pages.length > 1 ? pages.map((_, i) => `<i${i ? '' : ' class="on"'}></i>`).join('') : ''}</div>
      <button class="home-search">${icon('search', 13, 2.4)}Suchen</button>`;
  }
  function deskItems() {
    const shortcuts = [
      ['documents', 'Dokumente', folderArt(), HOME],
      ['projects', 'Projekte', folderArt('briefcase-business'), '/Projekte'],
      ['games', 'Spiele', folderArt('gamepad-2')],
    ];
    const { hideFiles, quick, pins } = os.prefs,
      phone = wm.narrow;
    const folders = shortcuts.map(
      ([id, text, drawing, path]) =>
        `<button data-short="${id}" ${path ? 'data-path="' + esc(path) + '"' : ''}>${drawing}<span>${text}</span></button>`,
    );
    const programs = (ids) =>
      ids
        .map((id) => os.apps.get(id))
        .filter(Boolean)
        .map((a) => `<button data-key="${esc(a.id)}">${appIcon(a)}<span>${esc(a.name)}</span></button>`);
    const files = os.fs
      .list(DESK)
      .map(
        (f) =>
          `<button data-path="${esc(f.path)}" title="${esc(leaf(f.path))}">${f.type === 'dir' ? folderArt() : '<span class="desk-file">' + icon('file-text', 40) + '</span>'}<span>${esc(leaf(f.path))}</span></button>`,
      );
    desk.hidden = hideFiles && !phone;
    // The phone has no room for a long Dock, so its favourites stand on the home screen.
    const html = phone
      ? homePages([
          ...(hideFiles ? [] : folders),
          ...programs(
            [...new Set([...phoneApps, ...pins, ...quick])].filter((id) => !phoneDock.includes(id)),
          ),
          ...(hideFiles ? [] : files),
        ])
      : [...folders, ...programs(quick), ...files].join('');
    if (html === drawn) return;
    const left = $('.pages', desk)?.scrollLeft;
    desk.innerHTML = drawn = html;
    const pages = $('.pages', desk);
    if (!pages) return;
    pages.scrollLeft = left || 0;
    pages.onscroll = () => {
      const at = Math.round(pages.scrollLeft / pages.clientWidth);
      $$('.page-dots i', desk).forEach((dot, i) => dot.classList.toggle('on', i === at));
    };
  }
  delegate(desk, 'click', 'button', (b) => {
    const { path, key } = b.dataset;
    if (b.matches('.home-search')) return spotlight(os);
    if (path) return os.openFile(path);
    if (!key) return os.launch('library', { section: 'play' });
    // A tap on the home screen returns to the app that is already open.
    const open = wm.narrow && wm.stack(null).find((w) => w.app.id === key);
    return open ? wm.activate(open, true) : safe(() => os.launch(key));
  });
  delegate(desk, 'contextmenu', 'button:not(.home-search)', (b, e) => {
    e.preventDefault();
    e.stopPropagation();
    const point = { x: e.clientX, y: e.clientY };
    if (b.dataset.key) return os.appMenu(os.apps.get(b.dataset.key), point);
    menu(
      point,
      [
        ['Öffnen', 'folder-open', () => b.click()],
        b.dataset.path && [
          'In Dateien zeigen',
          'folder',
          () => os.launch('files', { path: b.dataset.short ? b.dataset.path : DESK }),
        ],
        b.dataset.path &&
          !b.dataset.short && [
            'In den Papierkorb',
            'trash-2',
            async () => {
              const id = await os.fs.trash(b.dataset.path);
              showNotice('In den Papierkorb gelegt.', () => os.fs.restore(id));
            },
          ],
      ],
      'Schreibtisch',
    );
  });
  on(stage, 'contextmenu', (e) => {
    if (![stage, desk, wm.root].includes(e.target) && !e.target.matches('.pages, .page, .page-dots')) return;
    e.preventDefault();
    menu(
      { x: e.clientX, y: e.clientY },
      [
        ['Programme öffnen', 'layout-grid', open('library')],
        ['Neues Dokument', 'file-plus', () => os.newText(DESK)],
        [
          'Neuer Ordner …',
          'folder-plus',
          async () => {
            const n = await ask('Neuer Ordner', 'Name', 'Neuer Ordner', 'Anlegen', checkName);
            if (n) await os.fs.create(DESK, n);
          },
        ],
        wm.narrow
          ? ['Offene Apps', 'layout-dashboard', () => wm.overview()]
          : ['Fenster anordnen', 'columns-2', () => wm.arrange()],
        !!os.monitors.channel && ['Neuer Monitor', 'monitor-up', () => os.monitors.add()],
        null,
        ...spaceList(),
        null,
        ['Hintergrund ändern …', 'image', settings],
      ],
      'Schreibtisch',
    );
  });
  const dockButtons = () => $$('[data-key]', dock);
  os.dockItem = (id) =>
    [...dockButtons(), ...(wm.narrow ? $$('[data-key]', desk) : [])].find((b) => b.dataset.key === id);
  let prev = '',
    mouseX,
    moveFrame;
  function paintDock() {
    const stack = wm.stack(null);
    const pins = os.prefs.pins.filter((k) => !docked.includes(k));
    const utilities = ['terminal', 'settings'].filter((k) => !pins.includes(k));
    const known = [...docked, ...pins, ...utilities];
    const other = [
      ...new Set(stack.map((w) => w.app.id).filter((k) => os.apps.has(k) && !known.includes(k))),
    ].reverse();
    const full = os.fs.list(TRASH).length > 0;
    const visible = wm.narrow
      ? phoneDock
      : [...docked, ...pins, '|', ...utilities, ...other, '|', 'trash'];
    const entries = visible
      .map((id) => {
        if (id === '|') return '<span class="dock-sep"></span>';
        const app = id === 'trash' ? trashIcon : os.apps.get(id);
        if (!app) return '';
        const tasks = stack.filter((w) => w.app.id === id);
        const current = wm.front?.app === app;
        return `<button class="dock-item${tasks.length ? ' running' : ''}${full && id === 'trash' ? ' is-full' : ''}" data-key="${esc(id)}" aria-label="${esc(app.name)}" ${current ? 'aria-current="true"' : ''} aria-description="${tasks.length ? tasks.length + ' Fenster geöffnet' : 'Öffnen'}" draggable="${pins.includes(id)}">
        ${appIcon(app)}${tasks.length > 1 ? '<span class="count">' + tasks.length + '</span>' : ''}<span class="dock-dot"></span></button>`;
      })
      .join('');
    if (prev !== entries) {
      const focus = dock.contains(document.activeElement) && document.activeElement.dataset.key;
      const left = dock.scrollLeft;
      dock.innerHTML = entries;
      prev = entries;
      dock.scrollLeft = left;
      if (focus) os.dockItem(focus)?.focus({ preventScroll: true });
    }
    const sizeCap = (document.documentElement.clientWidth - 70) / ((visible.length - 2) * 1.18);
    dock.style.setProperty('--unit', clamp(sizeCap, 35, os.prefs.dockScale) + 'px');
  }
  const tip = el('div', 'dock-tip');
  tip.hidden = true;
  $('#overlays').append(tip);
  function hideTip() {
    tip.hidden = true;
    for (const b of dockButtons()) b.style.removeProperty('--lift');
  }
  function dockTip(b) {
    const r = b.getBoundingClientRect();
    tip.textContent = b.getAttribute('aria-label');
    tip.hidden = false;
    tip.style.left =
      clamp(r.left + r.width / 2, tip.offsetWidth / 2 + 5, innerWidth - tip.offsetWidth / 2 - 5) + 'px';
    tip.style.top = r.top - (os.prefs.magnify && !os.motionOff() ? 34 : 14) - tip.offsetHeight + 'px';
  }
  delegate(dock, 'pointerover', 'button', (b, e) => {
    if (e.pointerType === 'mouse') dockTip(b);
  });
  on(dock, 'pointermove', (e) => {
    if (
      e.pointerType !== 'mouse' ||
      !os.prefs.magnify ||
      os.motionOff() ||
      dock.scrollWidth > dock.clientWidth + 1
    )
      return;
    mouseX = e.clientX;
    if (moveFrame) return;
    moveFrame = requestAnimationFrame(() => {
      moveFrame = null;
      if (tip.hidden) return;
      const entries = dockButtons().map((b) => [b, b.getBoundingClientRect()]);
      for (const [b, r] of entries)
        b.style.setProperty(
          '--lift',
          (1 + 0.33 * Math.exp(-(((r.left + r.width / 2 - mouseX) / 55) ** 2))).toFixed(3),
        );
    });
  });
  on(dock, 'pointerleave', hideTip);
  on(dock, 'scroll', hideTip);
  on(dock, 'focusout', hideTip);
  delegate(dock, 'focusin', 'button', (b) => {
    if (b.matches(':focus-visible')) dockTip(b);
  });
  delegate(dock, 'click', 'button', (b, e) => {
    hideTip();
    const id = b.dataset.key;
    if (id === 'trash') {
      os.launch('files', { path: TRASH });
      return;
    }
    const active = wm.stack(null).filter((w) => w.app.id === id);
    const win = active.find((w) => w.space === wm.space) || active[0];
    const newWin = e.shiftKey || e.altKey;
    if (!newWin && win) {
      if (win === wm.front && active.length > 1) return os.appMenu(os.apps.get(id), b);
      wm.activate(win, true);
      if (id === 'library' && win.section !== 'all') win.reopen({ section: 'all' });
    } else safe(() => os.launch(id, { new: newWin }));
  });
  delegate(dock, 'contextmenu', 'button', (b, e) => {
    e.preventDefault();
    hideTip();
    const id = b.dataset.key;
    if (id === 'trash') {
      b.click();
      return;
    }
    os.appMenu(os.apps.get(id), b);
  });
  initDrops(os, desk, dock);
  os.syncShell = () => {
    os.updateTitle();
    paintDock();
  };
  os.refreshFiles = () => {
    deskItems();
    paintDock();
  };
  on(os.events, 'prefs', () => {
    os.refreshFiles();
    os.updateTitle();
  });
  on(window, 'resize', () => {
    hideTip();
    paintDock();
    if (wm.narrow) deskItems();
  });
  on(document, 'fullscreenchange', () => paintDock());
  os.syncShell();
  deskItems();
  os.shortcut = (e, inApp = false) => {
    if (e.isComposing || e.defaultPrevented || $('dialog[open]')) return;
    if (e.key === 'Escape') {
      if (wm.showing) {
        e.preventDefault();
        wm.leaveOverview();
      } else if (popupOpen()) {
        e.preventDefault();
        hidePopup(true);
      }
      return;
    }
    const edit = e.target.closest?.('input,textarea,select,[contenteditable]');
    // Option produces printable characters and dead keys in macOS text fields. Together with Control it
    // types nothing there, while on Windows the same pair is AltGr.
    const free = e.ctrlKey && navigator.platform.startsWith('Mac');
    if (edit && !free && e.altKey && (e.key.length === 1 || e.key === 'Dead')) return;
    const code = e.code;
    let run;
    if (e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
      if (!edit || ['KeyK', 'KeyM', 'KeyJ', 'KeyD'].includes(code))
        run = {
          KeyK: () => spotlight(os),
          KeyM: () => wm.minimize(),
          KeyN: newFile,
          KeyD: () => wm.reveal(),
          KeyJ: () => wm.cycle(),
          ArrowUp: () => wm.overview(),
          ArrowLeft: () => wm.place(wm.front, 'left'),
          ArrowRight: () => wm.place(wm.front, 'right'),
          Digit1: () => wm.switchTo(0),
          Digit2: () => wm.switchTo(1),
          Digit3: () => wm.switchTo(2),
        }[code];
    } else if (e.altKey && !e.metaKey && e.ctrlKey !== e.shiftKey) {
      // Shift + Alt + arrow selects words in a text field, Ctrl + Alt + arrow does not.
      if (edit && !free && !(e.ctrlKey && code.startsWith('Arrow'))) return;
      if (code === 'KeyN') run = () => os.monitors.next(wm.front);
      else if (Object.hasOwn(layoutKeys, code)) run = () => wm.place(wm.front, layoutKeys[code], true);
    } else if (!inApp && (e.metaKey || e.ctrlKey) && code === 'KeyK' && !edit) run = () => spotlight(os);
    if (run) {
      e.preventDefault();
      e.stopPropagation();
      safe(run);
    }
  };
  on(window, 'keydown', (e) => os.shortcut(e), null, { capture: true });
  longPress();
}
// Safari on the iPhone keeps a long press to itself, so the menu has to be asked for here.
function longPress() {
  let timer, start, held;
  const stop = () => clearTimeout(timer);
  on(
    window,
    'pointerdown',
    (e) => {
      stop();
      held = false;
      if (e.pointerType !== 'touch') return;
      start = e;
      timer = setTimeout(() => {
        const { clientX, clientY } = start;
        held = !e.target.dispatchEvent(
          new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX, clientY }),
        );
      }, 650);
    },
    null,
    { capture: true },
  );
  on(window, 'pointermove', (e) => {
    if (start && Math.hypot(e.clientX - start.clientX, e.clientY - start.clientY) > 8) stop();
  });
  for (const type of ['pointerup', 'pointercancel', 'contextmenu'])
    on(window, type, stop, null, { capture: true });
  // Browsers that do report the long press do so after the timer. Their report opens the menu afresh
  // instead of counting as a second press that closes it.
  on(window, 'contextmenu', (e) => held && e.isTrusted && hidePopup(), null, { capture: true });
  // Lifting the finger must not also open what lies underneath the menu.
  on(
    window,
    'click',
    (e) => {
      if (!held || !e.detail) return;
      held = false;
      e.preventDefault();
      e.stopPropagation();
    },
    null,
    { capture: true },
  );
}

function initDrops(os, desk, dock) {
  let dragged;
  document.addEventListener('dragstart', (e) => {
    const b = e.target.closest?.('[data-launch],[data-key]');
    if (!b || !b.draggable) return;
    const id = b.dataset.launch || b.dataset.key;
    if (!os.apps.has(id)) return;
    dragged = id;
    e.dataTransfer.setData('application/x-aurora-id', id);
    e.dataTransfer.effectAllowed = 'copyMove';
  });
  const clean = () => {
    dragged = null;
    dock.classList.remove('drag-over');
  };
  on(document, 'dragend', clean);
  on(dock, 'dragover', (e) => {
    if (!dragged) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
    dock.classList.add('drag-over');
  });
  on(dock, 'dragleave', (e) => {
    if (!dock.contains(e.relatedTarget)) dock.classList.remove('drag-over');
  });
  on(dock, 'drop', (e) => {
    if (!dragged) return;
    e.preventDefault();
    const id = dragged;
    clean();
    if (docked.includes(id)) return;
    const list = os.prefs.pins.filter((x) => x !== id);
    if (list.length >= 24) return showNotice('Es sind bereits 24 Favoriten im Dock.');
    const next = list.indexOf(e.target.closest('[data-key]')?.dataset.key);
    list.splice(next < 0 ? list.length : next, 0, id);
    os.configure({ pins: list });
    os.events.dispatchEvent(new Event('catalog'));
  });
  const root = $('#stage');
  on(root, 'dragover', (e) => {
    if (e.target.closest('.window')) return;
    if (dragged || e.dataTransfer.types.includes('Files')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
    }
  });
  on(root, 'drop', (e) => {
    if (e.target.closest('.window') || e.defaultPrevented) return;
    const id = dragged;
    clean();
    if (id) {
      e.preventDefault();
      if (!os.prefs.quick.includes(id)) os.shortcutIcon(os.apps.get(id));
    } else if (e.dataTransfer.files.length) {
      e.preventDefault();
      safe(() => os.importFiles([...e.dataTransfer.files], DESK));
    }
  });
  // Prevent a stray file drop replacing the entire workspace.
  for (const name of ['drop', 'dragover'])
    on(window, name, (e) => {
      if (e.dataTransfer?.types.includes('Files')) e.preventDefault();
    });
}
export function spotlight(os) {
  const wm = os.wm;
  wm.leaveOverview();
  const commands = [
    wm.narrow
      ? ['Offene Apps', 'layout-dashboard', () => wm.overview()]
      : ['Fenster anordnen', 'columns-2', () => wm.arrange()],
    ['Neues Dokument', 'file-plus', () => os.newText()],
    wm.narrow
      ? ['Home-Bildschirm', 'monitor', () => wm.home()]
      : ['Schreibtisch zeigen', 'monitor', () => wm.reveal()],
    ['Im Web suchen', 'globe', () => os.launch('browser')],
    ['Browser testen', 'badge-check', () => os.launch('help', { section: 'test' })],
    ['WebMCP verwenden', 'waypoints', () => os.launch('help', { section: 'mcp' })],
    ['Neuer Monitor (neuer Bildschirm im neuen Tab)', 'monitor-up', () => os.monitors.add()],
    !!wm.last?.windows?.length && ['Letzte Sitzung öffnen', 'history', () => wm.restore()],
    !!os.layout && ['Gesicherte Anordnung öffnen', 'layout-template', () => wm.restore(os.layout)],
    ['Anordnung sichern', 'save', () => os.saveLayout()],
    ['Hintergrund ändern', 'image', () => os.launch('settings', { section: 'look' })],
    ...os.prefs.spaces.map((s, i) => [s, 'panels-top-left', () => wm.switchTo(i)]),
  ].filter(Boolean);
  showDialog({
    title: 'Suche',
    body: `<label class="spot-input">${icon('search', 25)}<input type="search" autocapitalize="off" autocomplete="off" aria-label="Suche nach Programmen und Dateien" placeholder="Programme, Dateien, Aktionen …" role="combobox" aria-expanded="true" aria-controls="search-results"></label>
    <div id="search-results" role="listbox" aria-label="Treffer"></div>
    <div class="spot-help"><span>↑ ↓ auswählen</span> <span>↵ öffnen</span> <span>Esc schließen</span></div>`,
    ok: null,
    cancel: null,
    setup(d, done) {
      d.classList.add('spotlight');
      const field = $('input', d),
        list = $('#search-results', d);
      let at = 0,
        rows = [];
      const choose = (n) => {
        if (!rows[n]) return;
        done();
        safe(rows[n].run);
      };
      function select(n) {
        if (!rows.length) return;
        at = (n + rows.length) % rows.length;
        $$('[role=option]', list).forEach((b, i) => b.setAttribute('aria-selected', String(i === at)));
        const selected = $('[aria-selected=true]', list);
        field.setAttribute('aria-activedescendant', selected.id);
        selected.scrollIntoView({ block: 'nearest' });
      }
      function render() {
        const q = field.value.trim();
        at = 0;
        rows = [];
        if (q.match(/^[\d.,+\-*/()\s%]+$/) && /[0-9]/.test(q))
          try {
            const result = formatNumber(calculate(q));
            rows.push({
              drawing: icon('equal'),
              name: result,
              info: 'Im Rechner öffnen',
              run: () => os.launch('calculator', { expr: q }),
            });
          } catch {}
        const recent = new Set([...os.prefs.history, ...os.prefs.pins, 'files', 'library', 'settings']);
        const found = q
          ? findMatches(os, q).sort(
              (a, b) =>
                Number(b.name.toLowerCase().startsWith(q.toLowerCase())) -
                  Number(a.name.toLowerCase().startsWith(q.toLowerCase())) ||
                Number(a.kind === 'repo') - Number(b.kind === 'repo'),
            )
          : [...recent].map((id) => os.apps.get(id)).filter(Boolean);
        rows.push(
          ...found
            .slice(0, q ? 18 : 6)
            .map((a) => ({
              name: a.name,
              drawing: appIcon(a),
              info: os.kindName(a),
              run: () => os.launch(a.id),
            })),
        );
        if (q) {
          for (const f of os.fs.files.values()) {
            if (f.path === '/' || isUnder(f.path, TRASH) || !match(f.path, q) || rows.length >= 45) continue;
            rows.push({
              drawing: icon(f.type === 'dir' ? 'folder' : 'file-text'),
              name: leaf(f.path),
              info: f.path,
              run: () => os.openFile(f.path),
            });
          }
        }
        for (const [name, symbol, run] of commands.filter(([name]) => match(name, q)).slice(0, q ? 10 : 4))
          rows.push({ name, drawing: icon(symbol), info: 'Aktion', run });
        list.innerHTML =
          rows
            .map(
              ({ name, drawing, info }, i) =>
                `<button type="button" role="option" tabindex="-1" aria-selected="false" id="option-${i}" data-index="${i}">${drawing}<b>${esc(name)}</b><span>${esc(info)}</span></button>`,
            )
            .join('') || '<p class="muted">Keine Treffer. Versuche ein anderes Wort.</p>';
        if (rows.length) select(0);
        else field.removeAttribute('aria-activedescendant');
      }
      field.oninput = render;
      render();
      field.onkeydown = (e) => {
        if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
          e.preventDefault();
          select(at + (e.key === 'ArrowUp' ? -1 : 1));
        }
        if (e.key === 'Enter') {
          e.preventDefault();
          choose(at);
        }
      };
      delegate(list, 'click', 'button', (b) => choose(+b.dataset.index));
      d.addEventListener('pointerdown', (e) => {
        if (e.target === d) done();
      });
    },
  });
}
function controlPanel(anchor, os, fullscreen, saveState) {
  const { narrow } = os.wm;
  const p = popup(
    anchor,
    `<h3>Kontrollzentrum</h3>
    <div class="space-choices">${os.prefs.spaces.map((s, i) => `<button data-index="${i}" aria-pressed="${i === os.wm.space}">${icon('panels-top-left')}<span>${esc(s)}</span></button>`).join('')}</div>
    <div class="control-grid">${[
      ...(narrow
        ? [
            ['overview', 'layout-dashboard', 'Offene Apps'],
            ['transfer', 'archive', 'Datensicherung'],
            ['install', 'package-plus', 'App installieren'],
            ['help', 'book-open', 'Handbuch'],
            ['save', 'save', 'Anordnung sichern'],
          ]
        : [
            ['overview', 'layout-dashboard', 'Übersicht'],
            ['arrange', 'columns-2', 'Anordnen'],
            ['save', 'save', 'Anordnung sichern'],
            ['show', 'monitor', 'Schreibtisch zeigen'],
          ]),
      ['fullscreen', 'maximize', 'Vollbild'],
      ['monitors', 'monitor', 'Monitore'],
      ['settings', 'settings', 'Einstellungen'],
      ['test', 'badge-check', 'Browser testen'],
    ]
      .map(([k, s, t]) => btn(k, s, t, '', true))
      .join('')}</div>
    ${narrow ? '' : `<label class="range">Dock-Größe<input type="range" min="38" max="72" value="${os.prefs.dockScale}"></label>`}`,
    { label: 'Kontrollzentrum', align: 'right', toggle: true },
  );
  if (!p) return;
  delegate(p, 'click', '[data-index]', (b) => {
    hidePopup();
    os.wm.switchTo(+b.dataset.index);
  });
  delegate(p, 'click', '[data-do]', (b) => {
    hidePopup();
    safe(
      {
        overview: () => os.wm.overview(),
        arrange: () => os.wm.arrange(),
        show: () => os.wm.reveal(),
        fullscreen,
        monitors: () => monitorPanel(os, anchor),
        save: saveState,
        settings: () => os.launch('settings'),
        transfer: () => os.launch('transfer'),
        install: () => os.launch('install'),
        help: () => os.launch('help', { section: 'guide' }),
        test: () => os.launch('help', { section: 'test' }),
      }[b.dataset.do],
    );
  });
  if (!narrow) $('input', p).oninput = (e) => os.configure({ dockScale: +e.target.value });
}
function calendar(anchor, os) {
  const now = new Date(),
    date = new Date(now.getFullYear(), now.getMonth(), 1);
  function html() {
    const a = Array.from(
      { length: 42 },
      (_, i) => new Date(date.getFullYear(), date.getMonth(), 1 - ((date.getDay() + 6) % 7) + i),
    );
    return `<div class="month">${btn('prev', 'chevron-left', 'Voriger Monat')}<button data-do="now" title="Heute">${esc(formatDate(date, { month: 'long', year: 'numeric' }))}</button>${btn('next', 'chevron-right', 'Nächster Monat')}</div>
      <div class="weeks">${['Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa', 'So'].map((day) => '<b>' + day + '</b>').join('')}
      ${a.map((day) => `<span class="${day.getMonth() !== date.getMonth() ? 'outside' : ''} ${day.toDateString() === now.toDateString() ? 'today' : ''}">${day.getDate()}</span>`).join('')}</div>
      <button class="button full" data-do="plan">TerminPlaner öffnen</button>`;
  }
  const p = popup(anchor, html(), { label: 'Kalender', align: 'right', toggle: true });
  if (!p) return;
  delegate(p, 'click', 'button', (b) => {
    const cmd = b.dataset.do;
    if (cmd === 'plan') return os.launch('calendar-booking-planner');
    if (cmd === 'now') date.setFullYear(now.getFullYear(), now.getMonth(), 1);
    else date.setMonth(date.getMonth() + (cmd === 'prev' ? -1 : 1));
    p.innerHTML = html();
    $('[data-do=' + cmd + ']', p).focus();
  });
}
