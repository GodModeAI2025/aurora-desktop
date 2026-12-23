import { $, esc, delegate, plural } from '../core/base.js';
import { tile, fits, upright } from '../core/geometry.js';
import { icon } from './icons.js';
import { popup, hidePopup, safe } from './panels.js';
import { screens, showScreens } from './screens.js';

// Letters match the defaults of Magnet. Both Shift + Alt and Ctrl + Alt work, see shell.js.
export const layoutKeys = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'top',
  ArrowDown: 'bottom',
  KeyU: 'left-top',
  KeyI: 'right-top',
  KeyJ: 'left-bottom',
  KeyK: 'right-bottom',
  KeyD: 'third-1',
  KeyF: 'third-2',
  KeyG: 'third-3',
  KeyE: 'two-1',
  KeyR: 'two-2',
  KeyT: 'two-3',
  Enter: 'max',
  KeyC: 'center',
  Backspace: '',
};
const signs = { ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓', Enter: '↵', Backspace: '⌫' };
const groups = {
  Hälften: ['left', 'right', 'top', 'bottom'],
  Viertel: ['left-top', 'right-top', 'left-bottom', 'right-bottom'],
  Drittel: ['third-1', 'third-2', 'third-3'],
  'Zwei Drittel': ['two-1', 'two-2', 'two-3'],
  Fenster: ['max', 'center', ''],
};
const names = {
  left: 'Linke Hälfte',
  right: 'Rechte Hälfte',
  top: 'Obere Hälfte',
  bottom: 'Untere Hälfte',
  'left-top': 'Viertel links oben',
  'right-top': 'Viertel rechts oben',
  'left-bottom': 'Viertel links unten',
  'right-bottom': 'Viertel rechts unten',
  max: 'Maximieren',
  center: 'Zentrieren',
  '': 'Zurück zur Fenstergröße',
};
function nameOf(mode, view) {
  const [kind, n] = mode.split('-');
  if (!['third', 'two'].includes(kind)) return names[mode];
  const place = (upright(view) ? ['oben', 'Mitte', 'unten'] : ['links', 'Mitte', 'rechts'])[n - 1];
  return (kind === 'two' ? 'Zwei Drittel ' : 'Drittel ') + place;
}
function preview(mode, view) {
  if (!mode) return icon('undo-2', 17);
  const r =
    mode === 'center'
      ? { x: view.w * 0.2, y: view.h * 0.2, w: view.w * 0.6, h: view.h * 0.6 }
      : tile(mode, view);
  const share = (n, size) => ((n * 100) / size).toFixed(1) + '%';
  return `<i style="left:${share(r.x, view.w)};top:${share(r.y, view.h)};width:${share(r.w, view.w)};height:${share(r.h, view.h)}"></i>`;
}
export function layouts(wm, w, anchor) {
  if (wm.narrow) return wm.overview();
  const { view } = wm,
    { monitors } = wm.os;
  const keyOf = (mode) => {
    const code = Object.keys(layoutKeys).find((k) => layoutKeys[k] === mode);
    return '⇧⌥ ' + (signs[code] || code.slice(3));
  };
  const p = popup(
    anchor,
    `<h3>Fenster anordnen</h3><div class="layouts" style="--ratio:${Math.min(1.6, Math.max(0.62, view.w / view.h))}">${Object.entries(
      groups,
    )
      .map(
        ([title, list]) =>
          `<div role="group" aria-label="${title}"><span aria-hidden="true">${title}</span>${list
            .map((mode) => {
              const name = nameOf(mode, view);
              return `<button data-mode="${mode}" aria-label="${name}" title="${name} (${keyOf(mode)})" aria-pressed="${mode === w.mode}" ${mode === 'center' || mode === w.mode || fits(mode, view) ? '' : 'disabled'}>${preview(mode, view)}</button>`;
            })
            .join('')}</div>`,
      )
      .join('')}</div>${
      monitors.list().length
        ? `<h3>Auf anderen Monitor</h3><div class="monitor-choices">${monitors
            .list()
            .map((m) => `<button data-monitor="${m.n}">${icon('monitor-up', 17)}Monitor ${m.n}</button>`)
            .join('')}</div>`
        : ''
    }`,
    { label: 'Fenster anordnen', align: 'right', toggle: true },
  );
  if (!p) return;
  delegate(p, 'click', 'button', (b) => {
    hidePopup();
    if (b.dataset.monitor) safe(() => monitors.move(w, Number(b.dataset.monitor)));
    else wm.place(w, b.dataset.mode, true);
  });
}
export async function monitorPanel(os, anchor) {
  const { monitors } = os;
  // The list may still name a tab that crashed a moment ago.
  await monitors.refresh();
  const p = popup(
    anchor,
    `<h3>Monitore</h3>
    <p>Jeder Tab ist ein Monitor mit eigenen Fenstern und eigenem Hintergrund. Dateien, Dock und Einstellungen gelten für alle.</p>
    ${monitors.peers.size ? `<p>Ziehe ein Fenster auf einen anderen Bildschirm oder tippe es an.</p><div class="screens">${screens(os)}</div>` : ''}
    <div class="monitors"><div class="monitor this">${icon('monitor', 19)}<b>Monitor ${monitors.n}</b><span>Dieser Tab · ${plural(os.wm.items.size, 'Fenster', 'Fenster')}</span></div>${monitors
      .list()
      .map(
        (m) =>
          `<div class="monitor">${icon('monitor', 19)}<b>Monitor ${m.n}</b><span>${plural(m.windows.length, 'Fenster', 'Fenster')}</span></div>${m.windows
            .map(
              (v) =>
                `<div class="monitor-window"><span>${esc(v.title)}</span><button class="button" data-from="${m.n}" data-window="${esc(v.id)}" aria-label="${esc(v.title)} hierher holen">Hierher holen</button></div>`,
            )
            .join('')}`,
      )
      .join('')}</div>
    ${monitors.cut ? '<p>Ein weiterer Tab ist offen, aber nicht erreichbar. Startest du Aurora per Doppelklick, trennt dein Browser die Tabs. Über die Webadresse verbinden sie sich.</p>' : ''}
    ${
      monitors.channel
        ? `<div class="actions"><button class="button primary" data-new="tab">Neuer Monitor</button><button class="button" data-new="window">In eigenem Fenster</button></div>`
        : '<p>Dieser Browser verbindet Tabs hier nicht. Öffne Aurora über die Webadresse, um mehrere Monitore zu nutzen.</p>'
    }`,
    { label: 'Monitore', align: 'right', toggle: true },
  );
  if (!p) return;
  if (monitors.peers.size) {
    monitors.forgetPictures();
    showScreens($('.screens', p), os);
  }
  delegate(p, 'click', '.button', (b) => {
    hidePopup();
    if (b.dataset.new) return monitors.add(b.dataset.new === 'window');
    safe(() => monitors.fetch(Number(b.dataset.from), b.dataset.window));
  });
}
