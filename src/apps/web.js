import { deliver } from './handoff.js';
import { $, el, esc, parseURL, on, delegate } from '../core/base.js';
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
    const cap = { microphone: 'mic', camera: 'cam', 'display-capture': 'display' };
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
    !app.features.some((f) => ['mic', 'cam', 'display'].includes(f)) ||
    (await confirmAction(
      '„' + app.name + '“ schließen?',
      'Beende laufende Übertragungen und sichere Aufnahmen vor dem Schließen. Beim Minimieren bleibt die App geöffnet.',
      'Schließen',
    ));
  on(w.signal, 'abort', cleanup);
  start();
}
export function webWindow(w, os, args) {
  const urls = [];
  let index = -1;
  w.body.classList.add('web-surface');
  w.tools.innerHTML = `${btn('back', 'chevron-left', 'Zurück', 'disabled')}${btn('next', 'chevron-right', 'Vorwärts', 'disabled')}<form class="web-address"><input aria-label="Webadresse" name="url" required inputmode="url" autocomplete="off" placeholder="Webadresse eingeben"><button type="submit" class="tool" title="Adresse öffnen" aria-label="Adresse öffnen">${icon('arrow-right')}</button></form>${btn('ext', 'external-link', 'Im eigenen Tab öffnen', 'disabled')}`;
  const field = $('input', w.tools);
  w.body.innerHTML = `<div class="empty">${icon('compass', 44)}<strong>Eine Webseite ansehen</strong><p>Gib oben eine Webadresse ein. Manche Webseiten erlauben nur die Anzeige in einem eigenen Tab. Über den Pfeil rechts oben kannst du die Adresse direkt öffnen.</p></div>`;
  function show(n) {
    index = n;
    field.value = urls[n];
    const u = new URL(urls[n]);
    const frame = el('iframe');
    frame.title = u.hostname;
    frame.setAttribute('sandbox', 'allow-scripts allow-forms');
    frame.referrerPolicy = 'no-referrer';
    frame.allow = "camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'";
    frame.src = u.href;
    const hint = el(
      'div',
      'web-hint',
      '<span>Seite bleibt leer?</span>' +
        link(u.href, 'Im Tab öffnen') +
        btn('close-hint', 'x', 'Hinweis schließen'),
    );
    $('button', hint).onclick = () => hint.remove();
    w.body.replaceChildren(frame, hint);
    w.rename(u.hostname);
    $('[data-do=back]', w.tools).disabled = !index;
    $('[data-do=next]', w.tools).disabled = index === urls.length - 1;
    $('[data-do=ext]', w.tools).disabled = false;
  }
  function visit(raw) {
    try {
      const url = parseURL(raw, location.protocol === 'https:');
      urls.splice(index + 1);
      urls.push(url);
      show(urls.length - 1);
    } catch (error) {
      showNotice(error.message);
    }
  }
  $('form', w.tools).onsubmit = (e) => {
    e.preventDefault();
    visit(field.value);
  };
  delegate(w.tools, 'click', '[data-do]', (b) => {
    if (b.dataset.do === 'back') show(index - 1);
    if (b.dataset.do === 'next') show(index + 1);
    if (b.dataset.do === 'ext') window.open(urls[index], '_blank', 'noopener,noreferrer');
  });
  if (args.url) visit(args.url);
  else if (!args.restoring) field.focus();
}
