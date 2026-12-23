import { edition } from 'aurora:assets';
import { $, el, esc, on, jsonGet, jsonPut, plain, parseURL } from './core/base.js';
import { catalog, initialPins, docked, phoneDock, phoneApps, findApp, repository } from './catalog.js';
import { cleanSources } from './core/sources.js';
import { Volume, HOME, leaf, isUnder } from './core/volume.js';
import { engines, firstSites } from './core/web.js';
import { Windows } from './core/windows.js';
import { Monitors, claim, wallpaper } from './core/monitors.js';
import { initShell } from './ui/shell.js';
import { menu, showNotice, copyText } from './ui/panels.js';
import { library, programDetails } from './apps/library.js';
import { webApp } from './apps/web.js';
import { browser } from './apps/browser.js';
import { fileManager, viewer, ingest, exportItem } from './apps/files.js';
import { editor } from './apps/editor.js';
import { calculator } from './apps/calculator.js';
import { diffEditor } from './apps/diff.js';
import { terminal } from './apps/terminal.js';
import { workshop } from './apps/workshop.js';
import { manage, installedApp } from './apps/install.js';
import { transfer } from './apps/transfer.js';
import { settings, help, connectMCP } from './apps/settings.js';

const welcome = `# Willkommen bei Aurora

**Dein Schreibtisch im Browser.** Öffne Programme mit einem Klick. Ziehe Fenster an den linken und rechten Rand, um zwei Anwendungen nebeneinander zu benutzen. In der Fensterübersicht wechselst du zwischen drei Schreibtischen.

## Tastatur

- **Alt + K** öffnet die Suche nach Apps, Dateien und Aktionen.
- **Alt + ↑** zeigt die Fensterübersicht.
- **Alt + ← / →** ordnet ein Fenster an.
- **Alt + 1, 2 oder 3** wechselt den Schreibtisch.
- **Alt + M** minimiert. Über das Dock kommst du zurück.
- **Alt + Umschalt** mit **D, F, G** ordnet ein Fenster in Dritteln an, mit **E, R, T** in zwei Dritteln.

## Mehrere Monitore

Öffne Aurora in einem weiteren Tab, am schnellsten über die Suche nach **Neuer Monitor**. Er wird zu einem eigenen Monitor mit eigenen Fenstern und eigenem Hintergrund. **Alt + Umschalt + N** schiebt das aktive Fenster hinüber.

## Dein erster Text

Lege in „Dateien“ ein neues Dokument an oder schreibe direkt hier weiter. Im Schreibraum siehst du die Vorschau, die Wortzahl und frühere Fassungen. Die Änderungen werden lokal gespeichert.

## Dein Arbeitsstand

Über „Fenster“ kannst du die aktuelle Anordnung sichern. „Datensicherung“ exportiert eigene Dateien und Einstellungen. Daten geöffneter Web-Apps sicherst du in der jeweiligen App. Eine Fensteranordnung ist kein Backup von laufenden Sitzungen.
`;
export const names = ['Persönlich', 'Arbeit', 'Freizeit'];
const defaultPrefs = {
  spaces: names,
  wall: 'lake',
  iconSize: 58,
  sort: 'default',
  list: false,
  pins: initialPins,
  history: [],
  motion: false,
  opaque: false,
  large: false,
  hideFiles: false,
  columns: false,
  dockScale: 54,
  magnify: true,
  showTime: true,
  accent: 'blue',
  quick: [],
  groups: [],
  sites: firstSites,
  engine: 'bing',
  apart: [],
  sources: [],
};
export function preferences(v, apps) {
  const def = structuredClone(defaultPrefs);
  const known = (id) => typeof id === 'string' && apps.has(id);
  const ids = (list, max) => [...new Set(list.filter(known))].slice(0, max);
  if (!v || typeof v !== 'object') return def;
  for (const key in def) if (typeof def[key] === 'boolean' && typeof v[key] === 'boolean') def[key] = v[key];
  if (Array.isArray(v.spaces)) def.spaces = names.map((n, i) => plain(v.spaces[i], 30) || n);
  for (const [key, n] of [
    ['quick', 16],
    ['pins', 24],
    ['history', 48],
  ])
    if (Array.isArray(v[key])) def[key] = ids(v[key], n);
  if (Array.isArray(v.groups))
    def.groups = v.groups
      .filter((g) => plain(g?.name) && Array.isArray(g?.apps))
      .slice(0, 12)
      .map((g) => ({ name: plain(g.name, 40), apps: ids(g.apps, 8) }))
      .filter((g) => g.apps.length);
  if (Array.isArray(v.sites))
    def.sites = v.sites.slice(0, 40).flatMap((s) => {
      try {
        return { name: plain(s.name, 60) || 'Seite', url: parseURL(s.url) };
      } catch {
        return [];
      }
    });
  // These stand in the Dock anyway. A pin would show no effect there.
  def.pins = def.pins.filter((id) => !docked.includes(id));
  def.sources = cleanSources(v.sources);
  if (Array.isArray(v.apart)) def.apart = v.apart.filter((h) => typeof h === 'string').slice(0, 200);
  for (const [k, allowed] of [
    ['engine', Object.keys(engines)],
    ['wall', ['lake', 'dawn', 'mint', 'night', 'custom']],
    ['sort', ['name', 'group', 'default']],
    ['accent', ['blue', 'violet', 'teal', 'red']],
  ])
    if (allowed.includes(v[k])) def[k] = v[k];
  for (const [k, min, max] of [
    ['dockScale', 38, 72],
    ['iconSize', 42, 82],
  ])
    if (Number.isInteger(v[k]) && v[k] >= min && v[k] <= max) def[k] = v[k];
  return def;
}
const builtin = {
  library,
  files: fileManager,
  editor,
  viewer,
  calculator,
  browser,
  terminal,
  workshop,
  MDDIFF: diffEditor,
  install: manage,
  settings,
  help,
  transfer,
};
class Aurora {
  constructor(fs, monitor, picture) {
    this.fs = fs;
    this.apps = catalog(edition);
    this.local = !!edition.paths;
    this.events = new EventTarget();
    this.updateApps();
    this.prefs = this.stored();
    this.monitors = new Monitors(this, monitor);
    this.picture = picture;
    this.layout = jsonGet(this.monitors.slot('layout'), null);
    this.wm = new Windows(this);
    fs.addEventListener('change', ({ detail: { moved } }) => {
      if (moved) this.follow(moved);
      if (this.updateApps()) {
        // Read only. Another tab may be about to save the settings that belong to a new app.
        this.prefs = this.warned ? preferences(this.prefs, this.apps) : this.stored();
        this.events.dispatchEvent(new Event('prefs'));
        this.events.dispatchEvent(new Event('catalog'));
      }
      this.refreshFiles?.();
    });
    // Another tab changed the shared settings. Without this, the next click here would undo them.
    on(window, 'storage', (e) => {
      if (!['prefs', 'web', 'desk', 'sources'].some((key) => e.key === 'aurora.1.' + key)) return;
      this.prefs = this.stored();
      this.theme();
      this.events.dispatchEvent(new Event('prefs'));
      this.events.dispatchEvent(new Event('catalog'));
    });
  }
  // An open document or folder keeps its window when it is renamed or moved.
  follow({ from, to }) {
    for (const w of this.wm.stack(null))
      if (w.path && isUnder(w.path, from)) {
        w.path = to + w.path.slice(from.length);
        w.rename(leaf(w.path));
      }
    this.wm.save();
  }
  // Pictures live in the database, one per monitor. Local storage is too small for several.
  async setPicture(blob) {
    const { n } = this.monitors,
      data = blob && { type: blob.type, bytes: await blob.arrayBuffer() };
    await this.fs.meta(this.monitors.slot('wallpaper'), data || null);
    if (n === 1 && (this.fs.db || !blob)) localStorage.removeItem('aurora.1.wallpaper');
    if (this.picture.startsWith('blob:')) URL.revokeObjectURL(this.picture);
    this.picture = blob ? URL.createObjectURL(blob) : '';
  }
  updateApps() {
    let changed = false;
    for (const [id, a] of this.apps)
      if (a.kind === 'installed' && !this.fs.apps.has(id)) {
        this.apps.delete(id);
        changed = true;
      }
    for (const a of this.fs.apps.values()) {
      if (this.apps.has(a.id) && this.apps.get(a.id).kind !== 'installed') continue;
      if (this.apps.get(a.id)?.stamp === a.stamp) continue;
      this.apps.set(a.id, {
        id: a.id,
        name: a.name,
        group: 'lab',
        icon: 'app-window',
        tint: 'iris',
        kind: 'installed',
        stamp: a.stamp,
        description: a.description || 'Eine lokal installierte HTML-App.',
        features: [],
      });
      changed = true;
    }
    return changed;
  }
  // The browser's part, what refers to mounted repositories and the repositories themselves have their own
  // keys. Tabs still running an older Aurora rewrite the first one without them.
  stored() {
    const sources = jsonGet('sources', []);
    this.mountSources(sources);
    return preferences(
      { ...jsonGet('prefs', this.prefs), ...jsonGet('web', {}), ...jsonGet('desk', {}), sources },
      this.apps,
    );
  }
  // Runs before the settings are checked, because a favourite may name one of these projects.
  mountSources(list) {
    for (const [id, a] of this.apps) if (a.source) this.apps.delete(id);
    const linked = new Set([...this.apps.values()].map((a) => a.repo?.toLowerCase()));
    for (const { url: source, items } of cleanSources(list))
      for (const { url, name, about, page } of items) {
        if (linked.has(url.toLowerCase())) continue;
        const app = repository(url, name, about || 'Projekt auf ' + new URL(url).host + '.');
        linked.add(url.toLowerCase());
        this.apps.set(app.id, { ...app, page, source });
      }
  }
  store(key, value) {
    if (jsonPut(key, value) || this.warned) return;
    // A long list may not fit although everything else does.
    if (key === 'sources' && jsonPut('check', 1))
      return showNotice(
        'Die Liste der Repositories ist zu groß zum Speichern. Nach dem Neuladen gilt wieder die vorige.',
        null,
        '',
        9000,
      );
    this.warned = true;
    showNotice('Einstellungen bleiben nur in diesem Tab erhalten.');
  }
  configure(values, fire = true) {
    if (values.sources) this.mountSources(values.sources);
    this.prefs = preferences({ ...this.prefs, ...values }, this.apps);
    const { sources, ...rest } = this.prefs,
      { sites, engine, apart, columns, pins, quick, groups } = rest;
    this.store('prefs', rest);
    this.store('web', { sites, engine, apart });
    this.store('desk', { columns, pins, quick, groups });
    if (values.sources) this.store('sources', sources);
    this.theme();
    if (fire) this.events.dispatchEvent(new Event('prefs'));
  }
  motionOff() {
    return this.prefs.motion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  theme() {
    const p = this.prefs,
      root = document.documentElement;
    const { wall } = this.monitors;
    root.dataset.wall = wall;
    root.dataset.accent = p.accent;
    root.classList.toggle('still', p.motion);
    root.classList.toggle('opaque', p.opaque);
    root.classList.toggle('large-type', p.large);
    root.style.setProperty('--dock-size', p.dockScale + 'px');
    $('#background').style.backgroundImage =
      wall === 'custom' && this.picture ? 'url("' + this.picture + '")' : '';
  }
  recent(app) {
    if (['library', 'viewer'].includes(app.id)) return;
    this.prefs.history = [app.id, ...this.prefs.history.filter((id) => id !== app.id)].slice(0, 48);
    const { sources, ...rest } = this.prefs;
    jsonPut('prefs', rest);
    this.events.dispatchEvent(new Event('catalog'));
  }
  launch(input, args = {}) {
    const app = findApp(this.apps, input);
    if (!app) {
      showNotice('Das Programm ist nicht verfügbar.');
      return;
    }
    if (app.features.includes('tab')) {
      this.recent(app);
      window.open(app.local && !args.online ? app.local : app.url, '_blank', 'noopener,noreferrer');
      showNotice(
        app.name +
          (app.kind === 'repo' ? ' öffnet auf ' + new URL(app.url).host + '.' : ' benötigt ein eigenes Browserfenster.') +
          ' Falls es fehlt, erlaube den Tab-Start.',
      );
      return;
    }
    if (['files', 'editor', 'browser', 'viewer'].includes(app.id) && !args.path) args.alwaysNew = true;
    if (app.id === 'editor' && !args.path && !args.restoring) return this.newText();
    if (app.id === 'editor' && !args.path) return;
    return this.wm.open(app, args);
  }
  async newText(dir = HOME, initial = '', name = 'Ohne Titel.md') {
    const path = await this.fs.create(dir, name, initial, 'text/markdown', true);
    return this.launch('editor', { path, new: true });
  }
  openFile(path, opts = {}) {
    const file = this.fs.get(path);
    if (!file) {
      showNotice('Diese Datei wurde verschoben oder entfernt.');
      return;
    }
    if (file.type === 'dir') return this.launch('files', { path, ...opts });
    if (typeof file.data === 'string' && !opts.preview) return this.launch('editor', { path, ...opts });
    return this.wm.open(
      { id: 'viewer', name: leaf(path), kind: 'builtin', features: [], tint: 'aqua', icon: 'image' },
      { path, ...opts },
    );
  }
  importFiles(files, dir = HOME) {
    return ingest(this, files, dir);
  }
  download(path) {
    return exportItem(this.fs, path);
  }
  mount(w, args) {
    if (w.app.kind === 'builtin') return builtin[w.app.id](w, this, args);
    if (['installed', 'sample'].includes(w.app.kind)) return installedApp(w, this, args);
    return webApp(w, this, args);
  }
  // The home screen shows favourites and shortcuts alike, the desktop has a Dock for the first.
  isPinned(a) {
    const { pins, quick } = this.prefs;
    return pins.includes(a.id) || (this.wm.narrow && quick.includes(a.id));
  }
  pin(a) {
    const { pins, quick } = this.prefs,
      { narrow } = this.wm,
      on = !this.isPinned(a),
      rest = (list) => list.filter((id) => id !== a.id);
    if (on && pins.length >= 24)
      return showNotice('Es sind bereits 24 Favoriten vorhanden. Löse zuerst einen davon.');
    this.configure(
      on ? { pins: [...pins, a.id] } : { pins: rest(pins), ...(narrow && { quick: rest(quick) }) },
    );
    this.events.dispatchEvent(new Event('catalog'));
    const [now, gone] = narrow
      ? [' liegt jetzt auf dem Home-Bildschirm.', ' liegt nicht mehr auf dem Home-Bildschirm.']
      : [' ist jetzt im Dock.', ' wurde vom Dock gelöst.'];
    showNotice(a.name + (on ? now : gone));
  }
  // Some programs have a fixed place and need no choice.
  pinChoice(a) {
    const { narrow } = this.wm,
      pinned = this.isPinned(a);
    if ((narrow ? [...phoneDock, ...phoneApps] : docked).includes(a.id)) return false;
    const [add, remove] = narrow
      ? ['Auf den Home-Bildschirm', 'Vom Home-Bildschirm entfernen']
      : ['Ins Dock legen', 'Aus dem Dock lösen'];
    return [pinned ? remove : add, pinned ? 'star-off' : 'star', () => this.pin(a)];
  }
  shortcutIcon(a) {
    const quick = this.prefs.quick.slice(),
      i = quick.indexOf(a.id);
    if (i === -1 && quick.length >= 16) return showNotice('Es sind bereits 16 Verknüpfungen vorhanden.');
    if (i === -1) quick.push(a.id);
    else quick.splice(i, 1);
    this.configure({ quick });
  }
  kindName(a) {
    if (a.kind === 'repo') return 'Repository';
    if (a.features.includes('tab')) return 'Eigener Tab';
    if (a.kind === 'installed') return 'Hinzugefügt';
    if (a.kind === 'sample') return 'BrowserOS';
    if (a.local) return 'Lokale App';
    if (a.kind === 'builtin') return 'Integriert';
    return 'Web-App';
  }
  appChoices(a, w) {
    if (!this.apps.has(a.id)) return [];
    const quick = this.prefs.quick.includes(a.id);
    return [
      this.pinChoice(a),
      !this.wm.narrow && [
        quick ? 'Verknüpfung entfernen' : 'Auf den Schreibtisch',
        'monitor',
        () => this.shortcutIcon(a),
      ],
      !!a.url &&
        !a.features.includes('tab') && [
          'Im eigenen Tab öffnen',
          'external-link',
          () => window.open(a.local && !w?.online ? a.local : a.url, '_blank', 'noopener,noreferrer'),
        ],
      !!a.local &&
        !!a.url &&
        !a.features.includes('tab') && [
          w?.online ? 'Lokale Kopie starten' : 'Webversion starten',
          'globe',
          () => this.launch(a.id, { new: true, online: !w?.online }),
        ],
      !!a.page && [
        'Webseite öffnen',
        'globe',
        () => window.open(a.page, '_blank', 'noopener,noreferrer'),
      ],
      !!a.url && ['App-Link kopieren', 'link', () => copyText(a.url)],
      ['Informationen', 'info', () => programDetails(this, a)],
    ];
  }
  appMenu(a, b) {
    if (!a) return;
    const windows = this.wm.stack(null).filter((w) => w.app === a);
    menu(
      b,
      [
        ...windows.map((w) => [
          w.title + (w.minimized ? ' · minimiert' : ''),
          'app-window',
          () => this.wm.activate(w, true),
        ]),
        [
          windows.length ? 'Neues Fenster' : 'Öffnen',
          'arrow-up-right',
          () => this.launch(a.id, { new: !!windows.length }),
        ],
        null,
        ...this.appChoices(a),
        ...(windows.length ? [null, ['Fenster schließen', 'x', () => this.wm.close(windows[0])]] : []),
      ],
      a.name,
      'center',
      true,
    );
  }
  applyLink() {
    const params = new URLSearchParams(location.hash.slice(1));
    const key = params.get('app') || new URLSearchParams(location.search).get('app');
    const app = key && findApp(this.apps, key);
    // URLs cannot auto-start imports, local add-ons, popups or mutating commands.
    if (
      app &&
      ['web', 'builtin'].includes(app.kind) &&
      !app.features.includes('tab') &&
      app.id !== 'editor'
    ) {
      this.launch(app.id, { section: params.get('section') || undefined });
      return true;
    }
    if (key) showNotice('Öffne das gewünschte Programm in der Übersicht.');
    return false;
  }
}
async function boot() {
  const [fs, monitor] = await Promise.all([new Volume().start(welcome), claim()]);
  const os = new Aurora(fs, monitor, await wallpaper(fs, monitor));
  os.theme();
  initShell(os);
  os.ready = true;
  os.monitors.start();
  if (!os.applyLink() && !os.wm.narrow) os.launch('library');
  if (!fs.db)
    showNotice(
      'Browserspeicher fehlt. Exportiere Dateien vor dem Schließen.',
      () => os.launch('transfer'),
      'Sichern',
      15000,
    );
  on(window, 'hashchange', () => os.applyLink());
  on(window, 'beforeunload', (e) => {
    if (os.fs.busy || os.wm.stack(null).some((w) => w.dirty)) {
      e.preventDefault();
      e.returnValue = '';
    }
  });
  connectMCP(os);
  if (!os.local && location.protocol !== 'file:' && 'serviceWorker' in navigator && window.top === window) {
    navigator.serviceWorker
      .register('./sw.js', { scope: './', updateViaCache: 'none' })
      .then(() => {
        os.sw = true;
      })
      .catch(() => {
        os.sw = false;
      });
  }
  document.body.dataset.ready = 'true';
}
boot().catch((error) => {
  console.error(error);
  const fallback = el(
    'div',
    'startup-error',
    '<h1>Aurora Desktop</h1><p>' + esc(error.message) + '</p><button class="button">Erneut öffnen</button>',
  );
  $('button', fallback).onclick = () => location.reload();
  document.body.append(fallback);
});
