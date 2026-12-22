import { diffLines } from 'diff';
import { $, $$, esc, delegate, choose, download } from '../core/base.js';
import { safe } from '../ui/panels.js';
import { btn } from '../ui/icons.js';

export function diffEditor(w, os, args) {
  w.body.classList.add('diff-editor');
  w.body.innerHTML = `<div class="diff-inputs">${['Original', 'Überarbeitung']
    .map(
      (
        l,
        i,
      ) => `<div><div class="row"><label for="${w.id}-side-${i}">${l}</label>${btn('load', 'folder-open', l + ' öffnen', 'data-side="' + i + '"')}</div>
    <textarea id="${w.id}-side-${i}" placeholder="Text einfügen oder Datei öffnen" spellcheck="false"></textarea></div>`,
    )
    .join('')}</div>
    <div class="diff-caption"><span role="status">Zwei Texte vergleichen</span><button class="button primary" data-do="compare">Vergleichen</button></div>
    <pre class="diff-results"></pre>`;
  w.tools.innerHTML =
    btn('swap', 'arrow-left-right', 'Seiten tauschen') +
    btn('download', 'download', 'Rechte Fassung speichern');
  const fields = $$('textarea', w.body),
    result = $('.diff-results', w.body),
    label = $('[role=status]', w.body);
  let gen = 0,
    timer;
  function compare() {
    const version = ++gen;
    const [a, b] = fields.map((f) => f.value);
    result.replaceChildren();
    if (a === b) {
      label.textContent = a ? 'Die Texte sind identisch.' : 'Zwei Texte vergleichen';
      return;
    }
    if (a.length + b.length > 1800000) {
      label.textContent = 'Die Texte sind zusammen größer als 1,8 Millionen Zeichen.';
      return;
    }
    label.textContent = 'Vergleich läuft …';
    diffLines(a, b, {
      timeout: 3500,
      maxEditLength: 7000,
      callback: (parts) => {
        if (version !== gen || w.signal.aborted) return;
        if (!parts) {
          label.textContent = 'Zu viele Unterschiede. Vergleiche kürzere Abschnitte.';
          return;
        }
        let added = 0,
          removed = 0;
        const lines = [];
        for (const p of parts) {
          if (p.added) added += p.count;
          if (p.removed) removed += p.count;
          const mark = p.added ? '+ ' : p.removed ? '− ' : '  ';
          lines.push(
            `<span class="${p.added ? 'insert' : p.removed ? 'remove' : 'same'}">${esc(
              mark +
                p.value
                  .replace(/\r?\n$/, '')
                  .split(/\r?\n/)
                  .join('\n' + mark),
            )}</span>`,
          );
        }
        result.innerHTML = lines.join('');
        label.textContent = '+' + added + ' hinzugefügt · −' + removed + ' entfernt';
      },
    });
  }
  for (const field of fields)
    field.oninput = () => {
      gen++;
      w.dirty = true;
      clearTimeout(timer);
      timer = setTimeout(compare, 320);
    };
  delegate(w.node, 'click', '[data-do]', (b) =>
    safe(async () => {
      const k = b.dataset.do;
      if (k === 'load') {
        const [f] = await choose('.md,.txt,.csv,.log,.json,text/*');
        if (!f) return;
        if (f.size > 2000000) throw Error('Wähle eine Datei unter 2 MB.');
        fields[+b.dataset.side].value = await f.text();
        compare();
      }
      if (k === 'compare') compare();
      if (k === 'swap') {
        [fields[0].value, fields[1].value] = [fields[1].value, fields[0].value];
        compare();
      }
      if (k === 'download') {
        download(fields[1].value, 'Überarbeitung.md', 'text/markdown;charset=utf-8');
        w.dirty = false;
      }
    }),
  );
  w.beforeClose = async () =>
    !w.dirty ||
    (await import('../ui/panels.js')).confirmAction(
      'Vergleich schließen?',
      'Eingegebene Texte im Vergleich werden verworfen.',
      'Schließen',
      true,
    );
  w.carry = () => fields.map((f) => f.value);
  if (Array.isArray(args.data) && args.data.some(Boolean)) {
    fields.forEach((f, i) => (f.value = String(args.data[i] ?? '')));
    w.dirty = true;
    compare();
  }
}
