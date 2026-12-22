import { deliver } from './handoff.js';
import { $, el, esc, on, delegate } from '../core/base.js';
import { btn, icon, link } from '../ui/icons.js';
import { hidePopup, showError, confirmAction, showNotice } from '../ui/panels.js';

export function webApp(w, os, args) {
  const app = w.app;
  const local = !!app.local && !args.online;
  w.online = !!args.online;
  const addr = local ? new URL(app.local, location.href).href : app.url;
  const source = local ? 'Lokale Ausgabe' : 'Webversion';
  w.body.classList.add('web-surface');
  w.tools.innerHTML = `<span class="source" title="${source}">${icon(local ? 'hard-drive' : 'globe', 14)}${source}</span>${btn('refresh', 'rotate-cw', 'App neu laden')}${link(addr, 'Im eigenen Tab öffnen', 'external-link', false)}`;
  let frame,
    timer,
    loaded = false,
    handoff = args.handoff;
  const cleanup = () => {
    clearTimeout(timer);
    frame?.remove();
    frame = null;
  };
  const label = () =>
    local && location.protocol === 'file:' && app.needsServer
      ? 'Die App verwendet Module. Starte die lokale Ausgabe über den mitgelieferten lokalen Server.'
      : 'Prüfe deine Verbindung oder öffne die Anwendung in einem eigenen Tab.';
  function start() {
    cleanup();
    if (!local && !navigator.onLine) {
      showError(
        w.body,
        'Gerade offline',
        'Für ' +
          app.name +
          ' brauchst du die Verbindung zu GitHub Pages. Deine lokalen Werkzeuge bleiben verfügbar.',
        start,
      );
      return;
    }
    loaded = false;
    if (local && location.protocol === 'file:' && app.needsServer) {
      showError(w.body, 'Lokalen Server starten', label());
      if (app.url) $('.empty', w.body).insertAdjacentHTML('beforeend', link(app.url, 'Webversion öffnen'));
      return;
    }
    const box = el(
      'div',
      'loading',
      icon('loader-circle', 24) + '<span>' + esc(app.name) + ' wird geöffnet …</span>',
    );
    w.body.replaceChildren(box);
    // Only the fixed, first-party catalogue reaches this branch. Sideloaded code
    // and addresses typed by users go through different restricted frames.
    frame = el('iframe');
    frame.title = app.name;
    frame.referrerPolicy = 'no-referrer';
    const cap = { microphone: 'mic', camera: 'cam', 'display-capture': 'display', geolocation: 'geo' };
    frame.allow = [
      'fullscreen',
      'clipboard-write',
      'picture-in-picture',
      ...Object.entries(cap).map(([name, key]) => (app.features.includes(key) ? name : name + " 'none'")),
    ].join('; ');
    frame.src = addr;
    frame.onload = () => {
      loaded = true;
      clearTimeout(timer);
      box.remove();
      if (handoff) {
        const source = handoff;
        handoff = null;
        deliver(frame, app, addr, source, w.signal).catch(() =>
          showNotice('Import fehlgeschlagen. Öffne die Datei direkt in der App.'),
        );
      }
      try {
        const doc = frame.contentDocument;
        if (!doc) return;
        // Handle focus and shell shortcuts only, never inspect the application's data.
        doc.addEventListener(
          'pointerdown',
          () => {
            hidePopup();
            os.wm.activate(w);
          },
          true,
        );
        doc.addEventListener('keydown', (e) => os.shortcut(e, true), true);
      } catch {
        /* Cross-origin applications manage their own keys. */
      }
    };
    timer = setTimeout(() => {
      if (loaded || w.signal.aborted) return;
      box.classList.add('delayed');
      box.innerHTML =
        '<span>' +
        esc(label()) +
        '</span>' +
        link(addr, 'Im Tab öffnen') +
        btn('dismiss', 'x', 'Hinweis ausblenden');
      $('[data-do=dismiss]', box).onclick = () => box.remove();
    }, 12500);
    w.body.append(frame);
  }
  delegate(w.tools, 'click', '[data-do=refresh]', async () => {
    if (
      !loaded ||
      (await confirmAction(
        'App neu laden?',
        'Ungesicherte Änderungen in ' + app.name + ' können verloren gehen.',
        'Neu laden',
      ))
    )
      start();
  });
  w.beforeClose = async () =>
    !loaded ||
    !app.features.some((f) => ['mic', 'cam', 'display', 'geo'].includes(f)) ||
    (await confirmAction(
      '„' + app.name + '“ schließen?',
      'Beende laufende Übertragungen und sichere Aufnahmen vor dem Schließen. Beim Minimieren bleibt die App geöffnet.',
      'Schließen',
    ));
  on(w.signal, 'abort', cleanup);
  start();
}
