import { $, esc, on, delegate, fail, bytes } from '../core/base.js';
import {
  leaf,
  parent,
  join,
  isUnder,
  textFile,
  ext,
  TRASH,
  unique,
  makeFile,
  checkName,
} from '../core/volume.js';
import { makePackage } from '../core/packages.js';
import { btn, icon } from '../ui/icons.js';
import { showNotice, ask, confirmAction, safe } from '../ui/panels.js';
import { policy } from './install.js';

const sample = `<!doctype html>
<html lang="de">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Ideenzähler</title>
<style>
  body { margin: 0; min-height: 100dvh; display: grid; place-items: center;
    font: 16px system-ui; background: #e6effc; color: #172558; text-align: center; }
  output { display: block; font-size: 4rem; }
  button { border: 0; background: #243fbb; color: white; border-radius: 12px;
    font: 600 1rem system-ui; padding: 14px 22px; cursor: pointer; }
</style>
<main>
  <h1>Ideenzähler</h1>
  <output>0</output>
  <button>Eine Idee mehr</button>
</main>
<script>
  let n = 0;
  document.querySelector("button").onclick = () => {
    document.querySelector("output").value = ++n;
  };
</script>
</html>`;
export function workshop(w, os, args) {
  const fs = os.fs;
  let appPath = '',
    compiled,
    version = 0,
    withAssets = false;
  w.tools.innerHTML =
    btn('edit', 'code', 'Quelltext bearbeiten') +
    btn('build', 'play', 'Vorschau starten') +
    btn('install', 'package-plus', 'Als App installieren');
  w.body.classList.add('workshop');
  w.body.innerHTML = `<div class="build-tools"><select aria-label="Startdatei"></select>${btn('create', 'file-plus', 'Neues HTML-Projekt')}${btn('folder', 'folder-open', 'Projektordner öffnen')}</div>
    <div class="build-view"></div>
    <footer><span role="status"></span>${btn('share', 'files', 'Dateien im Projekt einbeziehen', 'aria-pressed="false"')}</footer>`;
  const select = $('select', w.body),
    view = $('.build-view', w.body),
    status = $('[role=status]', w.body);
  const control = (n) => $('[data-do=' + n + ']', w.node);
  function reset() {
    compiled = null;
    version++;
    withAssets = false;
    control('share').setAttribute('aria-pressed', 'false');
    view.innerHTML = `<div class="empty">${icon('panels-top-left', 41)}<strong>${appPath ? 'HTML-Vorschau' : 'Deine erste HTML-App'}</strong>
      <p>${appPath ? 'Starte ausschließlich eigenen oder geprüften Code. Die Vorschau läuft getrennt vom Schreibtisch.' : 'Lege ein kleines Beispiel an oder öffne eine HTML-Datei in „Dateien“.'}</p>
      <button class="button primary" data-do="${appPath ? 'build' : 'create'}">${appPath ? 'Vorschau starten' : 'Beispiel anlegen'}</button></div>`;
    status.textContent = appPath ? 'Einzeldatei · ' + leaf(appPath) : 'Keine Startdatei ausgewählt';
    for (const k of ['folder', 'share', 'edit', 'build', 'install']) control(k).disabled = !appPath;
    w.rename(appPath ? leaf(appPath) + ' · Werkbank' : 'Werkbank');
  }
  function update(preferred) {
    const files = [...fs.files.values()].filter(
      (f) => !isUnder(f.path, TRASH) && textFile(f) && ['html', 'htm'].includes(ext(f.path)),
    );
    const next = files.find((f) => f.path === preferred) || files.find((f) => f.path === appPath) || files[0];
    select.innerHTML = files.length
      ? files.map((f) => '<option>' + esc(f.path) + '</option>').join('')
      : '<option>Keine HTML-Datei</option>';
    select.disabled = !files.length;
    if (next) select.value = next.path;
    if (appPath !== (next?.path || '') || !view.children.length) {
      appPath = next?.path || '';
      reset();
    } else if (compiled && next && (withAssets || next.rev !== compiled.rev)) {
      status.textContent = 'Änderungen gespeichert. Vorschau erneut starten.';
      compiled = null;
    }
  }
  async function build() {
    const seq = ++version;
    const target = fs.get(appPath);
    if (!textFile(target)) fail('Startdatei fehlt.');
    const root = parent(appPath);
    const entries = withAssets
      ? [...fs.files.values()].filter(
          (f) =>
            f.type === 'file' &&
            isUnder(f.path, root) &&
            !isUnder(f.path, TRASH) &&
            /^(html?|svg|gif|png|jpe?g|webp|ico|css|js|mjs|woff2?|ttf|mp3|wav|mp4|ogg|avif)$/.test(
              ext(f.path),
            ),
        )
      : [target];
    const pkg = await makePackage(
      entries.map((f) => ({ ...f, name: f.path.slice(root === '/' ? 1 : root.length + 1) })),
      { entry: leaf(appPath) },
    );
    if (seq !== version || w.signal.aborted) return;
    const frame = document.createElement('iframe');
    frame.title = 'Vorschau ' + leaf(appPath);
    frame.setAttribute('sandbox', 'allow-scripts');
    frame.referrerPolicy = 'no-referrer';
    frame.setAttribute(
      'allow',
      "camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'",
    );
    frame.srcdoc = `<!doctype html><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${policy}">${pkg.html.replace(/^\s*<!doctype[^>]*>/i, '')}`;
    view.replaceChildren(frame);
    status.textContent =
      (withAssets ? 'Mit Projektdateien' : 'Einzeldatei') + ' · ' + bytes(new Blob([pkg.html]).size);
    compiled = { rev: target.rev, pkg };
    return pkg;
  }
  function action(b) {
    safe(async () => {
      const k = b.dataset.do;
      if (k === 'create') {
        const name = await ask('Neues HTML-Projekt', 'Projektordner', 'Mein Projekt', 'Anlegen', checkName);
        if (!name) return;
        const path = await fs.change((map) => {
          const dir = unique(map, '/Projekte', name),
            path = join(dir, 'index.html');
          map.set(dir, makeFile(dir));
          map.set(path, makeFile(path, sample, 'text/html'));
          return path;
        });
        update(path);
        await build();
      } else if (k === 'folder') os.launch('files', { path: parent(appPath) });
      else if (k === 'share') {
        if (!withAssets) {
          const root = parent(appPath);
          if (['/', TRASH, '/App-Daten'].includes(root))
            fail('Verschiebe die App zuerst in einen eigenen Projektordner.');
          if (
            !(await confirmAction(
              'Projektdateien einbeziehen?',
              'Verlinkte Skripte, Stile und Medien unter „' +
                root +
                '“ werden beim nächsten Start der Vorschau in die Seite eingebettet. Gib nur den Ordner eines vertrauenswürdigen Projekts frei.',
              'Einbeziehen',
            ))
          )
            return;
        }
        withAssets = !withAssets;
        version++;
        compiled = null;
        b.setAttribute('aria-pressed', String(withAssets));
        status.textContent = (withAssets ? 'Mit Projektdateien' : 'Einzeldatei') + ' · Vorschau neu starten';
      } else if (k === 'edit') {
        const editor = os.openFile(appPath);
        if (editor && !os.wm.narrow) {
          os.wm.place(w, 'right', true);
          os.wm.place(editor, 'left', true);
        }
      } else if (k === 'build') await build();
      else if (k === 'install') {
        if (!compiled) return showNotice('Starte zuerst die aktuelle Vorschau.');
        const pkg = compiled.pkg;
        const name = await ask(
          'App installieren?',
          'Name der geprüften Vorschau',
          pkg.name,
          'Installieren',
          (v) => v.slice(0, 56),
        );
        if (!name || pkg !== compiled?.pkg) return;
        const created = { ...pkg, name };
        await fs.change((files, apps) => {
          if (apps.has(pkg.id)) fail('Diese Fassung ist bereits installiert.');
          apps.set(pkg.id, created);
        });
        showNotice(name + ' ist jetzt in „Programme“.', () => os.launch(created.id), 'Öffnen');
      }
    });
  }
  delegate(w.tools, 'click', 'button', action);
  delegate(w.body, 'click', 'button', action);
  select.onchange = () => update(select.value);
  on(fs, 'change', () => update(), w.signal);
  w.keep = () => appPath;
  w.live = () => !!$('iframe', view) && 'Die Vorschau endet mit allem, was du darin eingegeben hast.';
  w.reopen = (o) => update(o.localPage || o.data);
  w.reopen(args);
}
