import { el, esc, uid, on, delegate, plain, choose, bytes, download, fail, report } from '../core/base.js';
import {
  leaf,
  parent,
  join,
  isUnder,
  textFile,
  checkName,
  size,
  HOME,
  TRASH,
  mkdirs,
  makeFile,
  ext,
} from '../core/volume.js';
import { readData, unpack } from '../core/archive.js';
import { packagePath, makePackage, packageLimit } from '../core/packages.js';
import { btn, icon, appIcon } from '../ui/icons.js';
import { safe, showNotice, showDialog, confirmAction } from '../ui/panels.js';

export function manage(w, os, args) {
  w.body.classList.add('reader');
  const render = () => {
    w.body.innerHTML = `<div class="paper">
      <h2>Eigene Apps</h2>
      <p>Öffne eine einzelne HTML-Datei oder ein Paket mit index.html. Auch BrowserOS-Ordner mit bos-app.json kannst du hinzufügen.</p>
      <div class="callout drop-pad">${icon('package-plus', 32)}
        <strong>HTML oder ZIP hier ablegen</strong>
        <div class="actions"><button class="button primary" data-do="file">Datei auswählen</button>
        ${'webkitdirectory' in document.createElement('input') ? '<button class="button" data-do="folder">Ordner auswählen</button>' : ''}</div>
      </div>
      <p class="hint">Nur aus vertrauenswürdigen Quellen installieren. Jede App hat einen eigenen Datenordner und läuft in einem getrennten Fenster ohne direkten Zugriff auf Aurora. Externe Skripte und Netzwerkabfragen sind eingeschränkt.</p>
      <h3>Installiert auf diesem Gerät</h3>
      <div class="pref-group">${
        [...os.fs.apps.values()]
          .map(
            (a) => `<div class="pref installed" data-key="${esc(a.id)}">
        <button data-do="open">${appIcon(os.apps.get(a.id))}<span>${esc(a.name)}<small>${bytes(new Blob([a.html]).size)}</small></span></button>
        ${btn('export', 'download', a.name + ' exportieren')}${btn('remove', 'trash-2', a.name + ' entfernen')}</div>`,
          )
          .join('') || '<p class="pref">Du hast noch keine Apps hinzugefügt.</p>'
      }</div>
      <p class="hint">Für eine Datensicherung mit App-Code wähle in „Datensicherung“ die Option für installierte Apps. Die Datenordner bleiben beim Entfernen erhalten.</p>
    </div>`;
  };
  async function add(entries) {
    const candidate = await makePackage(entries);
    if (w.signal.aborted) return;
    const name = await showDialog({
      title: 'App hinzufügen?',
      ok: 'Installieren',
      body: `<label class="field">Name<input type="text" name="name" maxlength="56" required value="${esc(candidate.name)}"></label>
      <p>${esc(candidate.description)}</p><p>Beim Öffnen führt die App JavaScript aus. Installiere nur eigenen oder geprüften Code.</p>`,
      validate: ({ name }) => plain(name, 56) || fail('Bitte gib einen Namen ein.'),
    });
    if (!name || w.signal.aborted) return;
    candidate.name = name;
    await os.fs.change((files, apps) => {
      apps.set(candidate.id, candidate);
      mkdirs(files, packagePath(candidate.id, '/home/user').root);
    });
    showNotice(name + ' wurde installiert.', () => os.launch(candidate.id), 'Öffnen');
  }
  async function drop(files) {
    if (!files.length) return;
    if (files.length === 1 && ext(files[0].name) === 'zip') {
      if (files[0].size > 48 * 1024 * 1024) fail('Das Archiv ist zu groß.');
      return add(unpack(new Uint8Array(await files[0].arrayBuffer())));
    }
    if (files.length > 500 || files.reduce((s, f) => s + f.size, 0) > packageLimit)
      fail('Wähle bis zu 500 Dateien und 20 MB.');
    const entries = [];
    for (const f of files) entries.push({ name: f.webkitRelativePath || f.name, ...(await readData(f)) });
    return add(entries);
  }
  w.reopen = async ({ importPath }) => {
    if (!importPath) return;
    const f = os.fs.get(importPath);
    if (!f || isUnder(importPath, TRASH) || f.type !== 'file') fail('Datei ist nicht verfügbar.');
    if (f.data instanceof Blob) return drop([new File([f.data], leaf(importPath), { type: f.mime })]);
    return add([{ name: leaf(importPath), data: f.data }]);
  };
  delegate(w.body, 'click', 'button', (b) =>
    safe(async () => {
      const k = b.dataset.do;
      if (k === 'file') return drop(await choose('.html,.htm,.zip'));
      if (k === 'folder') return drop(await choose('', true, true));
      const a = os.fs.apps.get(b.closest('[data-key]')?.dataset.key);
      if (!a) return;
      if (k === 'open') return os.launch(a.id);
      if (k === 'export') return download(a.html, a.name + '.html', 'text/html');
      if (
        k === 'remove' &&
        (await confirmAction(
          a.name + ' entfernen?',
          'Laufende Fenster der App werden geschlossen. Der Datenordner bleibt in „Dateien“ erhalten.',
          'Entfernen',
          true,
        ))
      ) {
        for (const win of os.wm.stack(null).filter((v) => v.app.id === a.id)) await os.wm.close(win, true);
        await os.fs.change((_, apps) => apps.delete(a.id));
      }
    }),
  );
  w.body.ondragover = (e) => {
    e.preventDefault();
    e.stopPropagation();
  };
  w.body.ondrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    const files = [...e.dataTransfer.files];
    safe(() => drop(files));
  };
  on(os.fs, 'change', render, w.signal);
  render();
  return w.reopen(args);
}

// This function is serialized into an opaque-origin frame. Keep it self-contained.
function bridge(id, nonce) {
  const pair = new MessageChannel(),
    port = pair.port1,
    wait = new Map();
  let index = 0;
  window.parent.postMessage({ aurora: nonce }, '*', [pair.port2]);
  port.onmessage = ({ data }) => {
    const f = wait.get(data.op);
    if (!f) return;
    wait.delete(data.op);
    clearTimeout(f.timer);
    if (data.error) f.reject(Error(data.error));
    else f.resolve(data.result);
  };
  const call = (method, args = {}) =>
    new Promise((resolve, reject) => {
      const op = ++index;
      const timer = setTimeout(() => {
        if (wait.delete(op)) reject(Error('Zeit für die Anfrage abgelaufen.'));
      }, 120000);
      wait.set(op, { resolve, reject, timer });
      port.postMessage({ op, method, args });
    });
  const api = {
    appId: id,
    appDir: '/apps/' + id,
    home: '/home/user',
    ping: () => call('ping'),
    writeFile: (path, content) => call('writeFile', { path, content }),
    openFile: () => call('open'),
    saveFile: (content, opts) => call('save', { content, defaultName: opts?.defaultName }),
  };
  for (const name of ['readFile', 'list', 'stat', 'mkdir', 'remove', 'exists'])
    api[name] = (path) => call(name, { path });
  window.BOS = Object.freeze(api);
  // A session-only alternative for legacy scripts in frames without Web Storage.
  for (const storeName of ['localStorage', 'sessionStorage']) {
    const values = new Map();
    try {
      Object.defineProperty(window, storeName, {
        value: {
          getItem: (k) => values.get(String(k)) ?? null,
          setItem: (k, v) => values.set(String(k), String(v)),
          removeItem: (k) => values.delete(String(k)),
          clear: () => values.clear(),
          key: (i) => Array.from(values.keys())[i] ?? null,
          get length() {
            return values.size;
          },
        },
      });
    } catch {}
  }
  window.dispatchEvent(new Event('bos-ready'));
}
export const policy =
  "default-src 'none'; script-src 'unsafe-inline' data: blob:; style-src 'unsafe-inline' data: blob:; img-src blob: data:; media-src blob: data:; font-src data: blob:; worker-src blob: data:; connect-src data: blob:; base-uri 'none'; form-action 'none'; object-src 'none'";
async function handle(fs, app, method, args, signal) {
  if (signal.aborted) fail('App geschlossen.');
  const id = app.id;
  if (method === 'ping') return { ok: true, appId: id, version: 1 };
  if (method === 'open') {
    const all = [...fs.files.values()].filter((f) => textFile(f) && !isUnder(f.path, TRASH));
    if (!all.length) fail('Keine Textdateien verfügbar.');
    const picked = await showDialog({
      title: 'Text an „' + app.name + '“ übergeben?',
      ok: 'Datei freigeben',
      body: `<p>Die App erhält eine Kopie der gewählten Datei.</p><label class="field">Datei<select required name="index"><option value="">Auswählen …</option>${all.map((f, i) => '<option value="' + i + '">' + esc(f.path) + '</option>').join('')}</select></label>`,
    });
    const f = all[picked?.index];
    if (!f || signal.aborted) fail('Abgebrochen');
    return { path: f.path, content: f.data, name: leaf(f.path) };
  }
  const content = () => {
    if (typeof args.content !== 'string' || args.content.length > packageLimit)
      fail('Übergib einen Text bis 20 MB.');
    return args.content;
  };
  if (method === 'save') {
    const value = content();
    const name = await showDialog({
      title: 'Datei von „' + app.name + '“ sichern?',
      ok: 'Kopie sichern',
      body: `<label class="field">Name in „Dokumente“<input type="text" name="name" required value="${esc(plain(args.defaultName) || 'Dokument.txt')}"></label><p>${bytes(new Blob([value]).size)} · Vorhandene Dateien bleiben erhalten.</p>`,
      validate: (f) => checkName(f.name),
    });
    if (!name || signal.aborted) fail('Abgebrochen');
    const path = await fs.create(HOME, name, value, 'text/plain', true);
    return { path, name: leaf(path) };
  }
  const { root, path, publicPath } = packagePath(
    id,
    method === 'list' && !args.path ? '/home/user' : args.path,
  );
  const ref = { path: publicPath },
    f = fs.get(path);
  const entry = (item, p) => ({ path: p, name: leaf(p), size: size(item), type: item.type });
  switch (method) {
    case 'list':
      return { ...ref, entries: fs.list(path).map((item) => entry(item, join(publicPath, leaf(item.path)))) };
    case 'readFile':
      if (textFile(f)) return { ...ref, name: leaf(path), content: f.data };
      break;
    case 'stat':
      if (f) return entry(f, publicPath);
      break;
    case 'exists':
      return { ...ref, exists: !!f, type: f?.type || null };
    case 'mkdir':
      await fs.change((map) => mkdirs(map, path));
      return { ...ref, ok: true };
    case 'remove':
      if (path === root || !f) fail('Hier kann nichts entfernt werden.');
      await fs.trash(path);
      return { ...ref, ok: true };
    case 'writeFile': {
      const data = content();
      if (f) {
        if (!textFile(f)) fail('Keine Textdatei.');
        await fs.write(path, data, f.rev);
      } else
        await fs.change((map) => {
          if (map.has(path)) fail('Datei ist schon vorhanden.');
          mkdirs(map, parent(path));
          map.set(path, makeFile(path, data, 'text/plain'));
        });
      return { ...ref, ok: true };
    }
    default:
      fail('Unbekannter Befehl.');
  }
  fail('Datei nicht gefunden.');
}
export function installedApp(w, os) {
  const app = w.app,
    pkg = app.kind === 'sample' ? app : os.fs.apps.get(app.id);
  if (!pkg?.html) fail('App fehlt.');
  const root = packagePath(app.id, '/home/user').root;
  w.tools.innerHTML = `<span class="source">${icon('shield-check', 15)}Getrennt</span>${btn('folder', 'folder', 'Eigene App-Daten')}${btn('info', 'info', 'Zugriff und Grenzen')}`;
  delegate(w.tools, 'click', 'button', (b) =>
    safe(async () => {
      if (b.dataset.do === 'folder') {
        if (!os.fs.get(root)) await os.fs.change((map) => mkdirs(map, root));
        return os.launch('files', { path: root });
      }
      await showDialog({
        title: app.name,
        ok: 'Schließen',
        cancel: null,
        body: `<p>Diese HTML-App läuft mit eigener Herkunft. Ihre Skripte können auf den eigenen Datenordner unter ${esc(root)} und auf von dir freigegebene Texte zugreifen.</p><p>BrowserOS-Dateien bleiben erhalten. Lokale Einstellungen im Webspeicher der App gelten nur für dieses Fenster. Fremde Skripte, Serverfunktionen und Hardwarezugriff sind eingeschränkt.</p><p>${esc(app.limit || '')}</p>`,
      });
    }),
  );
  w.body.classList.add('web-surface');
  const frame = el('iframe', 'app-frame');
  const nonce = uid();
  frame.title = app.name;
  frame.referrerPolicy = 'no-referrer';
  frame.setAttribute('sandbox', 'allow-scripts allow-downloads');
  frame.setAttribute('allow', "microphone 'none'; camera 'none'; geolocation 'none'; display-capture 'none'");
  let port,
    picking = false,
    pending = 0;
  on(
    window,
    'message',
    (e) => {
      if (
        port ||
        e.source !== frame.contentWindow ||
        e.origin !== 'null' ||
        e.data?.aurora !== nonce ||
        e.ports?.length !== 1
      )
        return;
      port = e.ports[0];
      port.onmessage = async ({ data }) => {
        if (!Number.isSafeInteger(data?.op) || w.signal.aborted) return;
        const { op, method, args } = data;
        const pick = ['open', 'save'].includes(method);
        if (pending >= 12 || (pick && picking)) {
          port.postMessage({ op, error: 'Andere Anfrage läuft.' });
          return;
        }
        if (pick) picking = true;
        pending++;
        try {
          const result = await handle(os.fs, app, method, args || {}, w.signal);
          if (!w.signal.aborted) port.postMessage({ op, result });
        } catch (error) {
          port.postMessage({ op, error: report(error) });
        } finally {
          if (pick) picking = false;
          pending--;
        }
      };
    },
    w.signal,
  );
  on(w.signal, 'abort', () => port?.close());
  const script = '(' + bridge.toString() + ')(' + JSON.stringify(app.id) + ',' + JSON.stringify(nonce) + ');';
  const page = pkg.html.replace(/^\s*<!doctype[^>]*>/i, '');
  frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}"><script>${script}<\/script>${page}`;
  w.body.replaceChildren(frame);
}
