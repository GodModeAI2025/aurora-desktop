import { $, esc, on, delegate, choose, download, formatDate, bytes, fail, report } from '../core/base.js';
import { size, HOME, checkBackupSize } from '../core/volume.js';
import { inspectBackup, applyBackup } from '../core/recovery.js';
import { icon } from '../ui/icons.js';
import { showNotice, showDialog, safe } from '../ui/panels.js';
import { askLock, lockText, sealBackup, isSealed, openBackup } from './sealed.js';

export function transfer(w, os) {
  const { fs } = os;
  const canWrite = typeof window.showDirectoryPicker === 'function' && window.isSecureContext;
  let folder,
    timer,
    lock = null,
    writing = false,
    last = '';
  w.body.classList.add('reader');
  w.body.innerHTML = `<div class="paper">
    <h2>Datensicherung</h2>
    <p data-totals></p>
    <div class="pref-group">
      <label class="pref"><span>Installierte Apps einschließen<small>Fügt die HTML-Programme aus „Eigene Apps“ hinzu.</small></span><input type="checkbox" name="apps"></label>
      <div class="pref"><span>Verschlüsselung<small data-lock></small></span><button class="button" data-do="lock"></button></div>
      <div class="pref"><span>Momentaufnahme<small>Dateien mit Versionsverlauf, Papierkorb und Einstellungen · bis 300 MB</small></span>
      <button class="button primary" data-do="save">${icon('download')}Sichern</button></div>
      ${
        canWrite
          ? `<div class="pref"><span>Ordner auf diesem Gerät<small data-folder>Bei Änderungen alle fünf Minuten eine neue Kopie speichern, solange dieses Fenster geöffnet ist.</small></span>
        <button class="button" data-do="folder">Auswählen …</button></div>`
          : ''
      }
    </div>
    <p class="hint" role="status" data-done></p>
    <p class="hint">Ohne Verschlüsselung kann jeder die JSON-Datei lesen. Speichere sie dann an einem geschützten Ort. Eigene Hintergründe, Fenster und interne Daten von Web-Apps sind ausgenommen. Nutze dafür die jeweilige App.</p>
    <h3>Sicherung öffnen</h3>
    <div class="pref-group"><div class="pref">
      <span>Dateien zurückholen<small>Aurora oder BrowserOS · JSON, auch verschlüsselt als AGE</small></span><button class="button" data-do="load">Importieren …</button>
    </div></div>
    <p class="hint">Der Import ergänzt deinen Bestand. Gleichnamige Dateien erhalten neue Namen. Alte BrowserOS-Dokumente liegen danach unter „Dokumente“. Systemkonfiguration, Zugangsdaten aus Systemdateien und Verweise auf externe App-Kataloge werden ausgelassen.</p>
    <h3>Lokaler Speicher</h3><div class="pref-group"><div class="pref"><span data-store></span>${navigator.storage?.persist && fs.db ? '<button class="button" data-do="persist">Speicherung anfragen</button>' : ''}</div></div>
  </div>`;
  const status = $('[data-done]', w.body),
    include = $('[name=apps]', w.body);
  function totals() {
    const files = [...fs.files.values()].filter((f) => f.type === 'file');
    $('[data-totals]', w.body).textContent =
      files.length +
      ' ' +
      (files.length === 1 ? 'Datei' : 'Dateien') +
      ' · ' +
      bytes(files.reduce((s, f) => s + size(f), 0)) +
      ' ohne Verlauf';
  }
  async function storage() {
    let persistent = false;
    try {
      persistent = await navigator.storage?.persisted?.();
    } catch {}
    $('[data-store]', w.body).textContent = !fs.db
      ? 'Flüchtiger Speicher. Sichere deine Daten vor dem Schließen.'
      : persistent
        ? 'Der Browser behandelt lokale Daten als dauerhaft. Eigene Sicherungen bleiben wichtig.'
        : 'Der Browser kann Daten bei Platzmangel löschen.';
    const b = $('[data-do=persist]', w.body);
    if (b) b.hidden = persistent;
  }
  function showLock() {
    $('[data-lock]', w.body).textContent = lock
      ? lockText(lock)
      : 'Aus. Auf Wunsch mit Kennwort oder Schlüssel.';
    $('[data-do=lock]', w.body).textContent = lock ? 'Ausschalten' : 'Einschalten …';
  }
  async function toggleLock() {
    if (!lock) {
      const chosen = await askLock();
      if (w.signal.aborted || !chosen) return;
      lock = chosen;
      status.textContent = 'Neue Sicherungen werden verschlüsselt.';
    } else {
      lock = null;
      // A folder that received encrypted copies must not silently get readable ones.
      status.textContent = folder
        ? 'Verschlüsselung und regelmäßige Sicherung sind aus. Wähle den Ordner neu, wenn er lesbare Kopien bekommen soll.'
        : 'Neue Sicherungen sind wieder lesbar.';
      if (folder) stop();
    }
    showLock();
  }
  showLock();
  totals();
  storage();
  on(fs, 'change', totals, w.signal);
  async function save(auto = false) {
    if (writing) return;
    const dest = auto ? folder : null,
      by = lock;
    const key = fs.version + JSON.stringify(os.prefs) + include.checked + !!by;
    if (auto && (!dest || last === key)) return;
    writing = true;
    try {
      for (const win of os.wm.stack(null)) if (win.dirty && win.save) await win.save();
      if (os.wm.stack(null).some((v) => v.dirty && v.save))
        fail('Ein Entwurf wurde noch nicht gespeichert. Prüfe den Schreibraum.');
      const snapshot = await fs.snapshot(os.prefs, include.checked);
      const text = JSON.stringify(snapshot);
      if (by) status.textContent = 'Sicherung wird verschlüsselt …';
      const content = by ? await sealBackup(text, by) : new Blob([text], { type: 'application/json' });
      checkBackupSize(content.size);
      const name = 'Aurora-' + snapshot.savedAt.replace(/[:.]/g, '-') + (by ? '.json.age' : '.json');
      if (dest) {
        const file = await dest.getFileHandle(name, { create: true });
        const writer = await file.createWritable();
        await writer.write(content);
        await writer.close();
        last = key;
      } else download(content, name);
      status.textContent =
        (dest ? 'Kopie gespeichert' : 'Download erstellt') +
        (by ? ' · verschlüsselt' : '') +
        ' · ' +
        formatDate(Date.now()) +
        ' · ' +
        bytes(content.size);
    } finally {
      writing = false;
    }
  }
  const folderBtn = $('[data-do=folder]', w.body);
  function stop() {
    folder = null;
    last = '';
    clearInterval(timer);
    if (folderBtn) {
      folderBtn.textContent = 'Auswählen …';
      $('[data-folder]', w.body).textContent = 'Regelmäßige Sicherung ist aus.';
    }
  }
  on(w.signal, 'abort', () => {
    stop();
    lock = null;
  });
  w.live = () =>
    [
      folder && 'Die regelmäßige Sicherung in „' + folder.name + '“ endet. Wähle den Ordner dort neu aus.',
      lock && 'Die Verschlüsselung der Sicherungen ist dort wieder aus.',
    ]
      .filter(Boolean)
      .join(' ');
  async function automatic() {
    if (folder) return stop();
    try {
      const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
      if (w.signal.aborted) return;
      folder = handle;
      folderBtn.textContent = 'Stoppen';
      $('[data-folder]', w.body).textContent =
        'Aktiv in „' +
        folder.name +
        '“ · alle fünf Minuten bei Änderungen, solange dieses Fenster geöffnet ist.';
      await save(true);
      if (folder)
        timer = setInterval(
          () =>
            save(true).catch((error) => {
              stop();
              status.textContent = report(error);
            }),
          300000,
        );
    } catch (e) {
      stop();
      if (e.name !== 'AbortError') throw e;
    }
  }
  async function load() {
    const [file] = await choose('.json,.age,application/json');
    if (!file) return;
    checkBackupSize(file.size);
    const text = (await isSealed(file)) ? await openBackup(file) : await file.text();
    if (text === null) return;
    let json;
    try {
      json = JSON.parse(text);
    } catch {
      fail('Diese Datei ist kein gültiges JSON.');
    }
    const plan = await inspectBackup(json);
    if (w.signal.aborted) return;
    const count = [...plan.files.values()].filter((f) => f.type === 'file').length;
    const opts = await showDialog({
      title: 'Bestand ergänzen?',
      ok: 'Importieren',
      body: `<p>${esc(file.name)} · ${count} ${count === 1 ? 'Datei' : 'Dateien'}</p>
      <p>Alle vorhandenen Dateien bleiben erhalten. Inhalte aus dem alten Papierkorb liegen danach unter „Dokumente“.</p>
      ${plan.skipped ? '<p>' + plan.skipped + ' Einträge werden ausgelassen, etwa Systemdateien und externe Verweise.</p>' : ''}
      ${
        plan.apps.size
          ? `<label class="pref"><input type="checkbox" name="apps"><span>App-Code übernehmen<small>Nur aus vertrauenswürdigen Quellen. Kein automatischer Start.</small></span></label>
        <ul>${[...plan.apps.values()].map((a) => '<li>' + esc(a.name) + '</li>').join('')}</ul>`
          : ''
      }
      ${plan.prefs ? '<label class="pref"><input type="checkbox" name="prefs"><span>Einstellungen übernehmen<small>Ersetzt Darstellung, Dock, Schreibtischnamen und Suchdienst. Favoriten im Browser kommen hinzu.</small></span></label>' : ''}`,
      validate: (data) => {
        if (!plan.files.size && !data.apps) fail('Wähle die Apps aus oder brich den Import ab.');
        return data;
      },
    });
    if (!opts) return;
    const result = await fs.change((files, apps) => applyBackup(plan, !!opts.apps, files, apps));
    if (result.prefs && opts.prefs) {
      const { sites, apart, sources } = os.prefs,
        saved = { sites: [], apart: [], sources: [], ...result.prefs };
      const more = [saved.sites].flat().filter((s) => !sites.some((own) => own.url === s?.url));
      os.configure({
        ...saved,
        sites: [...sites, ...more],
        apart: [...new Set([...apart, saved.apart].flat())],
        sources: [...sources, ...[saved.sources].flat()],
      });
    }
    status.textContent =
      'Import abgeschlossen. Hinzugefügt wurden ' +
      result.added +
      ' Einträge und ' +
      result.installed +
      ' Apps.';
    showNotice('Sicherung importiert.', () => os.launch('files', { path: HOME }), 'Dokumente');
  }
  delegate(w.body, 'click', 'button', (b) =>
    safe(async () => {
      if (b.dataset.do === 'folder') return automatic();
      if (b.dataset.do === 'lock') return toggleLock();
      if (b.dataset.do === 'persist') {
        const ok = await navigator.storage.persist();
        await storage();
        status.textContent = ok ? 'Speicherung wurde gewährt.' : 'Der Browser hat die Anfrage abgelehnt.';
        return;
      }
      b.disabled = true;
      try {
        if (b.dataset.do === 'save') await save();
        else await load();
      } catch (error) {
        status.textContent = report(error);
        throw error;
      } finally {
        b.disabled = false;
      }
    }),
  );
}
