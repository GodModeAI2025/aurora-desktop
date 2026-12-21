import { canShare, shareFile } from './handoff.js';
import { lineFormat } from '../core/lines.js';
import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { $, esc, on, delegate, formatDate, download, percentage, plural } from '../core/base.js';
import { HOME, TRASH, isUnder, leaf, parent, join, textFile, checkName } from '../core/volume.js';
import { btn, icon } from '../ui/icons.js';
import { showNotice, showDialog, confirmAction, menu, ask, safe, problem } from '../ui/panels.js';

function markdown(raw) {
  const renderer = new marked.Renderer();
  renderer.html = (token) => esc(token.text);
  renderer.image = (token) => '[' + esc(token.text || 'Bild') + ']';
  const dirty = marked.parse(raw, { renderer, async: false, gfm: true });
  // No remote images, pasted forms, styles or active content in a note.
  const safe = DOMPurify.sanitize(dirty, {
    ALLOWED_TAGS: [
      'a',
      'strong',
      'em',
      'del',
      'code',
      'pre',
      'blockquote',
      'ul',
      'ol',
      'li',
      'h1',
      'h2',
      'h3',
      'h4',
      'h5',
      'h6',
      'p',
      'hr',
      'br',
      'table',
      'thead',
      'tbody',
      'tr',
      'th',
      'td',
    ],
    ALLOWED_ATTR: ['href', 'title', 'start'],
    ALLOW_DATA_ATTR: false,
    ALLOW_ARIA_ATTR: false,
    RETURN_DOM_FRAGMENT: true,
  });
  for (const a of safe.querySelectorAll('a')) {
    if (!/^https?:\/\//i.test(a.getAttribute('href') || '')) {
      a.removeAttribute('href');
      continue;
    }
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
  }
  return safe;
}
export function editor(w, os) {
  const fs = os.fs,
    initial = fs.get(w.path);
  if (!textFile(initial) || isUnder(initial.path, TRASH))
    throw Error('Diese Datei ist nicht als Text verfügbar.');
  let rev = initial.rev,
    goal = initial.goal || 0,
    preview = initial.path === HOME + '/Willkommen.md' ? 'read' : 'write';
  let pending = null,
    saveTimer,
    viewTimer,
    statsTimer,
    changes = 0,
    snapshot = false;
  let serialize = lineFormat(initial.data);
  w.rename(leaf(w.path));
  w.tools.innerHTML =
    btn('view', 'book-open', 'Vorschau und Editor') +
    btn('history', 'history', 'Frühere Fassungen') +
    btn('more', 'ellipsis-vertical', 'Dokumentaktionen');
  w.body.classList.add('editor');
  w.body.innerHTML = `<div class="edit-actions">${[
    ['heading', 'heading-2', 'Überschrift'],
    ['bold', 'bold', 'Fett'],
    ['italic', 'italic', 'Kursiv'],
    ['list', 'list', 'Liste'],
    ['code', 'code', 'Code'],
    ['quote', 'quote', 'Zitat'],
    ['rule', 'minus', 'Trennlinie'],
  ]
    .map(([key, s, t]) => btn(key, s, t))
    .join('')}
    <span class="space"></span>${btn('split', 'columns-2', 'Geteilte Ansicht')}</div>
    <div class="edit-content"><textarea aria-label="Dokumenttext" placeholder="Schreib hier …" spellcheck="true"></textarea><article class="markdown" aria-label="Markdown-Vorschau"></article></div>
    <footer class="lib-status"><button class="save-state" data-do="save" aria-live="polite">${icon('check', 14)} Gesichert</button><button data-do="goal" class="track-goal"></button></footer>`;
  const input = $('textarea', w.body),
    output = $('article', w.body),
    status = $('.save-state', w.body),
    progress = $('.track-goal', w.body);
  input.value = initial.data;
  const current = () => serialize(input.value);
  const label = (title, symbol = 'check') => {
    status.innerHTML = icon(symbol, 14) + ' ' + esc(title);
  };
  const idle = () => label(fs.db ? 'Gesichert' : 'Nur in diesem Tab', fs.db ? 'check' : 'alert-circle');
  function stats() {
    const total = (input.value.match(/[\p{Letter}\p{Number}][\p{Letter}\p{Number}'’\-]*/gu) || []).length;
    progress.textContent = goal
      ? total.toLocaleString('de-DE') +
        ' / ' +
        plural(goal, 'Wort', 'Wörter') +
        ' · ' +
        percentage(total, goal) +
        ' %'
      : plural(total, 'Wort', 'Wörter');
    progress.title = 'Wortziel festlegen';
  }
  function paint() {
    if (preview === 'write') return;
    if (input.value.length > 450000) {
      output.textContent = 'Für große Dokumente ist nur die Textansicht verfügbar.';
      return;
    }
    const y = output.scrollTop;
    try {
      output.replaceChildren(markdown(input.value));
    } catch {
      output.textContent = input.value;
    }
    output.scrollTop = y;
  }
  function view(mode) {
    preview = mode;
    w.body.dataset.view = mode;
    $('[data-do=view]', w.tools).setAttribute('aria-pressed', String(mode !== 'write'));
    $('[data-do=split]', w.body).setAttribute('aria-pressed', String(mode === 'both'));
    $('textarea', w.body).hidden = mode === 'read';
    output.hidden = mode === 'write';
    $('.edit-actions', w.body).hidden = mode === 'read';
    paint();
    if (mode !== 'read') input.focus();
  }
  const dirty = () => {
    w.dirty = true;
    changes++;
    label('Speichert …', 'clock-3');
    clearTimeout(saveTimer);
    clearTimeout(viewTimer);
    clearTimeout(statsTimer);
    saveTimer = setTimeout(() => safe(save), 180);
    viewTimer = setTimeout(paint, 90);
    statsTimer = setTimeout(stats, 75);
  };
  async function save() {
    clearTimeout(saveTimer);
    if (pending) return pending;
    if (!w.dirty) return true;
    pending = (async () => {
      try {
        while (w.dirty) {
          const revision = changes,
            value = current(),
            checkpoint = snapshot;
          let fresh;
          try {
            fresh = await fs.write(w.path, value, rev, { goal, checkpoint });
          } catch (error) {
            if (!error.conflict) throw error;
            const old = w.path;
            const dir = fs.get(parent(old))?.type === 'dir' ? parent(old) : HOME;
            const path = await fs.create(dir, 'Entwurf ' + leaf(old).slice(-160), value, 'text/plain', true);
            w.path = path;
            w.rename(leaf(path));
            w.rev = fresh = fs.get(path).rev;
            os.wm.save();
            if (goal) fresh = await fs.write(path, value, fresh, { goal });
            showNotice(
              'Die bisherige Datei hat sich geändert. Dein Text liegt als eigener Entwurf in „' +
                leaf(dir) +
                '“.',
              fs.get(old) ? () => os.openFile(old) : null,
              'Original öffnen',
              12000,
            );
          }
          rev = fresh;
          snapshot = false;
          if (changes === revision) {
            w.dirty = false;
            idle();
          }
        }
        return true;
      } catch (error) {
        label('Sichern fehlgeschlagen', 'circle-alert');
        problem(error);
        return false;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }
  function reload() {
    if (w.dirty || pending) return;
    const file = fs.get(w.path);
    if (!textFile(file)) {
      label('Datei verschoben', 'circle-alert');
      return;
    }
    if (file.rev === rev) return;
    const position = input.selectionStart;
    rev = file.rev;
    goal = file.goal || 0;
    input.value = file.data;
    serialize = lineFormat(file.data);
    input.setSelectionRange(position, position);
    stats();
    paint();
    idle();
  }
  async function history() {
    if (!(await save())) return;
    const versions = fs.get(w.path)?.history || [];
    if (!versions.length) return showNotice('Nach der ersten Änderung findest du hier den Vorgänger.');
    const revision = rev;
    const selected = await showDialog({
      title: 'Frühere Fassungen',
      ok: 'Wiederherstellen',
      large: true,
      body: `<label class="field">Gesichert am<select name="version">${versions.map((v, i) => `<option value="${i}">${esc(formatDate(v.time, { dateStyle: 'medium', timeStyle: 'medium' }))} · ${v.data.length} Zeichen</option>`).join('')}</select></label>
      <pre class="version-preview"></pre><p class="muted">Die aktuelle Fassung bleibt im Verlauf.</p>`,
      setup(d) {
        const s = $('select', d);
        s.onchange = () => {
          $('pre', d).textContent = versions[+s.value].data || 'Leeres Dokument';
        };
        s.onchange();
      },
      validate: (d) => versions[+d.version],
    });
    if (!selected) return;
    if (revision !== rev) return showNotice('Es gibt eine neue Fassung. Öffne den Verlauf erneut.');
    input.value = selected.data;
    serialize = lineFormat(selected.data);
    snapshot = true;
    dirty();
    await save();
    paint();
  }
  async function rename() {
    if (!(await save())) return;
    const name = await ask('Dokument umbenennen', 'Dateiname', leaf(w.path), 'Umbenennen', checkName);
    if (!name || name === leaf(w.path)) return;
    const dest = join(parent(w.path), name);
    await fs.move(w.path, dest);
    w.path = dest;
    rev = fs.get(dest).rev;
    w.rename(name);
    os.wm.save();
    idle();
  }
  const notation = {
    heading: ['## ', ''],
    bold: ['**', '**'],
    italic: ['_', '_'],
    code: ['`', '`'],
    list: ['- ', ''],
    quote: ['> ', ''],
    rule: ['\n\n---\n\n', ''],
  };
  function insert(k) {
    const [before, after] = notation[k],
      { selectionStart: a, selectionEnd: b } = input;
    const fragment = input.value.slice(a, b);
    input.setRangeText(before + fragment + after, a, b, 'end');
    input.focus();
    input.setSelectionRange(a + before.length, b + before.length);
    dirty();
  }
  function action(b) {
    safe(async () => {
      const k = b.dataset.do;
      if (Object.hasOwn(notation, k)) return insert(k);
      if (k === 'view') view(preview === 'read' ? 'write' : 'read');
      if (k === 'split') view(preview === 'both' ? 'write' : 'both');
      if (k === 'history') return history();
      if (k === 'save') return save();
      if (k === 'goal') {
        const value = await showDialog({
          title: 'Wortziel',
          ok: 'Übernehmen',
          body: `<label class="field">Anzahl Wörter<input name="n" type="number" value="${goal}" min="0" max="2000000" required></label><p class="muted">Mit 0 schaltest du das Ziel aus.</p>`,
        });
        if (value) {
          goal = +value.n;
          dirty();
          stats();
          await save();
        }
      }
      if (k === 'more')
        menu(
          b,
          [
            ['Umbenennen …', 'pencil', rename],
            ['Kopie anlegen', 'copy', () => os.newText(parent(w.path), current(), leaf(w.path))],
            canShare(w.path) && ['Kopie in App öffnen …', 'share', () => shareFile(os, w.path)],
            ['Wortziel …', 'target', () => progress.click()],
            ['Frühere Fassungen', 'history', history],
            ['In Dateien zeigen', 'folder-open', () => os.launch('files', { path: parent(w.path) })],
            /\.html?$/i.test(w.path) && [
              'In der Werkbank ansehen',
              'square-code',
              async () => {
                if (await save()) os.launch('workshop', { localPage: w.path });
              },
            ],
            null,
            [
              'Herunterladen',
              'download',
              () => download(current(), leaf(w.path), 'text/plain;charset=utf-8'),
            ],
            [
              'Vorschau drucken',
              'printer',
              () => {
                paint();
                const before = preview;
                view('read');
                w.node.classList.add('printing');
                window.addEventListener(
                  'afterprint',
                  () => {
                    w.node.classList.remove('printing');
                    view(before);
                  },
                  { once: true },
                );
                window.print();
              },
            ],
          ],
          'Dokumentaktionen',
          'right',
        );
    });
  }
  delegate(w.tools, 'click', '[data-do]', action);
  delegate(w.body, 'click', '[data-do]', action);
  input.oninput = dirty;
  input.onblur = () => safe(save);
  on(input, 'keydown', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    if (e.key === 's') {
      e.preventDefault();
      safe(save);
    }
    if (e.key === 'b' || e.key === 'i') {
      e.preventDefault();
      insert(e.key === 'b' ? 'bold' : 'italic');
    }
  });
  on(
    document,
    'visibilitychange',
    () => {
      if (document.hidden) safe(save);
    },
    w.signal,
  );
  on(w.signal, 'abort', () => {
    [saveTimer, statsTimer, viewTimer].forEach(clearTimeout);
  });
  on(fs, 'change', reload, w.signal);
  w.beforeClose = async () =>
    (await save()) ||
    (await confirmAction(
      'Ungesicherten Text verwerfen?',
      'Lade den Text vor dem Schließen über die Dokumentaktionen herunter.',
      'Verwerfen',
      true,
    ));
  w.save = save;
  idle();
  stats();
  view(preview);
}
