import { esc, bytes, fail } from '../core/base.js';
import { leaf, ext, isUnder, TRASH, size } from '../core/volume.js';
import { types } from '../core/archive.js';
import { showDialog, showNotice } from '../ui/panels.js';

// Explicit, one-shot handovers to a short list of documented first-party import paths.
// No broad file system access, arbitrary destinations, repeated imports on reload or URL triggers.
const receivers = [
  ['leselicht', ['txt', 'md', 'markdown', 'docx'], '#input-file', 'als Skript prüfen'],
  ['knowledge-vault', ['md', 'txt'], '#io-imp-md', 'als neue Notiz speichern'],
  ['spreadsheet-bi-studio', ['csv'], '#fileCsvImport', 'als neues Blatt importieren'],
  ['qr-studio', ['png', 'jpeg', 'jpg', 'webp'], '#drop', 'als Bild für den Code verwenden'],
];
const receiversFor = (path) =>
  isUnder(path, TRASH) ? [] : receivers.filter(([, formats]) => formats.includes(ext(path)));
export const canShare = (path) => receiversFor(path).length > 0;
export async function shareFile(os, path) {
  const editor = os.wm.stack(null).find((w) => w.app.id === 'editor' && w.path === path);
  if (editor?.dirty) {
    if (!(await editor.save())) return;
    if (path !== editor.path) fail('Es gibt einen zweiten Entwurf. Wähle die gewünschte Fassung erneut.');
  }
  await os.fs.refresh();
  const file = os.fs.get(path);
  if (file?.type !== 'file') fail('Datei fehlt.');
  const options = receiversFor(path).filter(([id]) => os.apps.get(id)?.kind === 'web');
  if (!options.length) fail('Für dieses Format ist keine direkte Übergabe eingerichtet.');
  const manual =
    location.protocol === 'file:' ||
    !globalThis.DataTransfer ||
    options.some(([id]) => {
      const a = os.apps.get(id);
      return new URL(a.local || a.url, location.href).origin !== location.origin;
    });
  const selected = await showDialog({
    title: 'Kopie in App öffnen',
    ok: manual ? 'Herunterladen und öffnen' : 'Kopie übergeben',
    body: `<p><strong>${esc(leaf(path))}</strong> · ${bytes(size(file))}</p>
      <label class="field">Ziel wählen<select name="id">${options.map(([id, , , use]) => '<option value="' + esc(id) + '">' + esc(os.apps.get(id).name + ' · ' + use) + '</option>').join('')}</select></label>
      <p>${
        manual
          ? 'Importiere die heruntergeladene Kopie danach selbst in der geöffneten App. Für die direkte Übergabe starte Aurora und die Apps über dieselbe Webadresse.'
          : 'Nur diese Datei wird an ein neues Fenster übergeben. Die gewählte App kann die Kopie in ihrem eigenen Speicher behalten.'
      } Die Originaldatei bleibt unverändert.</p>`,
  });
  if (!selected) return;
  const to = options.find(([id]) => id === selected.id);
  if (!to) fail('Die gewählte App ist nicht verfügbar.');
  await os.fs.refresh();
  if (os.fs.get(path)?.rev !== file.rev) fail('Die Datei hat sich geändert. Öffne die neue Fassung erneut.');
  const app = os.apps.get(to[0]);
  if (!app.local && !navigator.onLine) fail('Für die Web-App ist eine Verbindung erforderlich.');
  if (manual) await os.download(path);
  os.launch(app.id, { new: true, handoff: manual ? null : file });
}
export async function deliver(frame, app, addr, file, signal) {
  const match = receiversFor(file.path).find(([id]) => id === app.id);
  if (!match) return;
  const doc = frame.contentDocument,
    url = new URL(addr);
  const valid = () =>
    !signal.aborted &&
    doc &&
    frame.contentDocument === doc &&
    url.origin === location.origin &&
    doc.URL === url.href;
  // Wait for the app's first real render, including its initial IndexedDB read.
  const ready = {
    'knowledge-vault': '#folder-list > *',
    'spreadsheet-bi-studio': '#sheetTabs > *',
    leselicht: '#word-stats:not(:empty)',
    'qr-studio': '#status[data-state=ok]',
  };
  for (let i = 0; i < 120 && valid(); i++) {
    const selector = match[2],
      target = doc.querySelector(selector);
    const drop = selector === '#drop';
    if (
      target &&
      doc.querySelector(ready[app.id]) &&
      (drop ? target.ondrop : target.type === 'file' && (target.onchange || app.id === 'leselicht'))
    ) {
      const host = doc.defaultView,
        transfer = new host.DataTransfer();
      transfer.items.add(
        new host.File([file.data], leaf(file.path), {
          type: types[ext(file.path)] || file.mime,
          lastModified: file.time,
        }),
      );
      if (drop)
        target.dispatchEvent(
          new host.DragEvent('drop', { dataTransfer: transfer, cancelable: true, bubbles: true }),
        );
      else {
        target.files = transfer.files;
        target.dispatchEvent(new host.Event('change', { bubbles: true }));
      }
      return;
    }
    await new Promise((done) => setTimeout(done, 100));
  }
  if (!signal.aborted)
    showNotice(
      'Die App konnte die Datei nicht annehmen. Lade sie in „Dateien“ herunter und importiere sie direkt in der App.',
      null,
      '',
      8000,
    );
}
