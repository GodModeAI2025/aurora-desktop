import { $, $$, el, esc, on, delegate, jsonGet, jsonPut, parseURL, plain } from '../core/base.js';
import {
  engines,
  firstSites,
  address,
  adapt,
  player,
  outside,
  hostOf,
  isLocked,
  onRefusal,
} from '../core/web.js';
import { btn, icon } from '../ui/icons.js';
import { menu, showNotice, ask, copyText } from '../ui/panels.js';

const limit = 12;
const proven = [engines.bing[1], ...firstSites.map((s) => s.url)];
const rights = 'allow-scripts allow-forms allow-popups allow-popups-to-escape-sandbox';
// Browsers block unencrypted pages inside encrypted ones.
const plainHTTP = (url) => location.protocol === 'https:' && url.startsWith('http:');
// Hosts shown in here on request although they looked refused. Lasts until Aurora reloads.
const insisted = new Set();
const short = (url) => (url ? hostOf(url) : 'Startseite');
const valid = (url) => {
  try {
    return parseURL(url) === url;
  } catch {
    return false;
  }
};

export function browser(w, os, args) {
  const tabs = [];
  let at = 0;
  const now = () => tabs[at],
    here = (tab = now()) => tab.urls[tab.at],
    recent = () => [jsonGet('web.recent', [])].flat().filter(valid);
  w.tools.innerHTML = `${btn('back', 'chevron-left', 'Zurück')}${btn('next', 'chevron-right', 'Vorwärts')}${btn('reload', 'rotate-cw', 'Seite neu laden')}<form class="web-address"><input aria-label="Adresse oder Suche" name="url" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go" placeholder="Adresse oder Suche"><button type="submit" class="tool" title="Öffnen" aria-label="Öffnen">${icon('arrow-right')}</button></form>${btn('star', 'star', 'Zu Favoriten')}${btn('apart', 'picture-in-picture-2', 'In eigenem Fenster öffnen')}${btn('add', 'plus', 'Neuer Tab')}${btn('page', 'ellipsis-vertical', 'Seite')}`;
  w.body.classList.add('web-browser');
  w.body.innerHTML =
    '<div class="web-tabs" role="group" aria-label="Tabs" hidden></div><div class="web-panes"></div>';
  const field = $('input', w.tools),
    strip = $('.web-tabs', w.body),
    panes = $('.web-panes', w.body);
  const tool = (key) => $('[data-do=' + key + ']', w.tools);
  const starred = (url) => os.prefs.sites.findIndex((s) => s.url === url);

  function paint() {
    const tab = now(),
      url = here();
    for (const t of tabs) t.pane.hidden = t !== tab;
    strip.hidden = tabs.length < 2;
    strip.innerHTML = tabs
      .map(
        (t, i) =>
          `<span class="${t === tab ? 'on' : ''}"><button data-tab="${i}" aria-pressed="${t === tab}">${esc(short(here(t)))}</button>${btn('drop', 'x', short(here(t)) + ' schließen', 'data-at="' + i + '"')}</span>`,
      )
      .join('');
    if (document.activeElement !== field) field.value = url;
    tool('back').disabled = !tab.at;
    tool('next').disabled = tab.at === tab.urls.length - 1;
    for (const k of ['reload', 'apart', 'star']) tool(k).disabled = !url;
    const saved = starred(url) >= 0,
      star = tool('star');
    star.setAttribute('aria-pressed', String(saved));
    star.title = saved ? 'Aus Favoriten entfernen' : 'Zu Favoriten';
    star.setAttribute('aria-label', star.title);
    w.rename(url ? short(url) : 'Browser');
    os.wm.save();
  }
  function startPage(tab) {
    const last = recent().slice(0, 8);
    tab.pane.innerHTML = `<div class="web-start"><h2>Favoriten</h2>
      <div class="web-sites">${
        os.prefs.sites
          .map(
            (s, i) =>
              `<button data-site="${i}" title="${esc(s.url)}"><b aria-hidden="true">${esc([...s.name][0].toUpperCase())}</b><span>${esc(s.name)}</span></button>`,
          )
          .join('') || '<p class="muted">Öffne eine Seite und tippe auf den Stern.</p>'
      }</div>
      ${last.length ? `<h2>Zuletzt besucht</h2><div class="web-recent">${last.map((u) => `<button data-url="${esc(u)}">${icon('history', 15)}<b>${esc(short(u))}</b><span>${esc(decode(u))}</span></button>`).join('')}</div>` : ''}
      <div class="pref-group"><label class="pref"><span>Suchen mit<small>${isLocked(engines[os.prefs.engine][1]) ? 'Öffnet in einem eigenen Fenster, weil der Dienst keine Einbettung erlaubt.' : 'Treffer öffnen in einem neuen Tab deines Browsers.'}</small></span><select data-engine>${Object.entries(
        engines,
      )
        .map(
          ([k, [name]]) => `<option value="${k}" ${k === os.prefs.engine ? 'selected' : ''}>${name}</option>`,
        )
        .join('')}</select></label>
      ${last.length || os.prefs.apart.length ? '<div class="pref"><span>Verlauf<small>Besuchte Adressen und die Anbieter, für die du „Eigenes Fenster“ gewählt hast.</small></span><button class="button" data-do="forget">Leeren</button></div>' : ''}</div>
      <p class="hint">Viele große Webseiten verbieten die Anzeige innerhalb anderer Seiten. Aurora öffnet sie in einem eigenen Fenster über diesem hier.</p></div>`;
  }
  function decode(url) {
    try {
      return decodeURI(url.replace(/^https?:\/\/(?:www\.)?[^/]+\/?/, '')).slice(0, 90);
    } catch {
      return '';
    }
  }
  function explain(tab, url, found) {
    tab.pane.innerHTML = `<div class="empty">${icon('picture-in-picture-2', 40)}<strong>${esc(short(url))} öffnet in einem eigenen Fenster</strong><p>${plainHTTP(url) ? 'Die Seite wird ohne Verschlüsselung übertragen. Innerhalb von Aurora lässt dein Browser das nicht zu.' : found ? 'Innerhalb von Aurora lässt sich die Seite nicht anzeigen. Meist verbietet das der Anbieter, manchmal ist sie gerade nicht erreichbar.' : 'Der Anbieter erlaubt keine Anzeige innerhalb anderer Seiten. Das legt er selbst fest, Aurora kann es nicht umgehen.'}</p><div class="actions"><button class="button primary" data-do="apart">Fenster öffnen</button>${plainHTTP(url) ? '' : '<button class="button" data-do="force">Trotzdem hier versuchen</button>'}</div></div>`;
  }
  // Foreign pages keep their own origin, otherwise most of them stay blank without cookies and storage.
  // Pages opened on Aurora's own address do not, because they could then reach into the desktop. After a
  // redirect to that address, or in a frame inside the page, the browser offers no way to prevent it.
  function load(tab, url, quiet, own = new URL(url).origin === location.origin) {
    const frame = (tab.frame = el('iframe'));
    frame.title = short(url);
    frame.setAttribute('sandbox', rights + (own ? '' : ' allow-same-origin'));
    // YouTube's player stays closed unless it learns which site shows it.
    frame.referrerPolicy = url.startsWith(player) ? 'strict-origin' : 'no-referrer';
    frame.allow = "fullscreen; camera 'none'; microphone 'none'; display-capture 'none'; geolocation 'none'";
    frame.src = url;
    const hint = el(
      'div',
      'web-hint',
      `<span>Seite bleibt leer?</span><button class="button" data-do="remember">Eigenes Fenster</button>${btn('hush', 'x', 'Hinweis schließen')}`,
    );
    frame.onload = () => {
      setTimeout(() => hint.remove(), 12000);
      // Take the origin away from a page that arrived by redirect as soon as it can be told.
      const address = !own && frame.contentDocument?.URL;
      if (address && address !== 'about:blank' && tab.frame === frame) load(tab, address, quiet, true);
    };
    const known = proven.some((start) => url.startsWith(start));
    tab.pane.replaceChildren(frame, ...(known ? [] : [hint]));
    if (own || known || url.startsWith(player) || insisted.has(hostOf(url))) return;
    tab.pane.append(
      onRefusal(frame, url, () => {
        if (tab.frame !== frame) return;
        tab.frame = null;
        explain(tab, url, true);
        // Browsers allow a new window only shortly after a click or a key.
        const allowed = navigator.onLine && navigator.userActivation?.isActive !== false;
        if (!quiet && allowed && tab === now()) apart(url);
      }),
    );
  }
  function show(tab, quiet) {
    const url = here(tab);
    tab.frame = null;
    if (!url) startPage(tab);
    else if (plainHTTP(url) || (!insisted.has(hostOf(url)) && isLocked(url, os.prefs.apart))) {
      explain(tab, url);
      if (!quiet) apart(url);
    } else load(tab, url, quiet);
    paint();
  }
  function visit(url, tab = now()) {
    tab.urls.splice(tab.at + 1, Infinity, url);
    tab.at = tab.urls.length - 1;
    if (url) jsonPut('web.recent', [url, ...recent().filter((u) => u !== url)].slice(0, 40));
    show(tab);
  }
  function go(text) {
    let url;
    try {
      url = address(text, os.prefs.engine);
      // A page opened by double click has no address the player would accept.
      if (location.protocol !== 'file:') url = adapt(url);
    } catch (error) {
      return showNotice(error.message);
    }
    // The own programs need more rights than a web page gets here.
    const app = [...os.apps.values()].find(
      (a) => ['web', 'page'].includes(a.kind) && [url, url + '/'].includes(a.url),
    );
    field.blur();
    if (app) {
      paint();
      return os.launch(app.id);
    }
    visit(url);
  }
  function add(url = '', quiet = false) {
    if (tabs.length >= limit)
      return showNotice('Mehr als zwölf Tabs hält ein Fenster nicht. Öffne ein neues.');
    const tab = { urls: [url], at: 0, pane: el('div', 'web-pane web-surface') };
    tabs.push(tab);
    panes.append(tab.pane);
    at = tabs.length - 1;
    show(tab, quiet);
  }
  function drop(i) {
    if (tabs.length === 1) return;
    tabs.splice(i, 1)[0].pane.remove();
    if (i < at || at === tabs.length) at--;
    paint();
    ($$('[data-tab]', strip)[strip.hidden ? -1 : at] || field).focus();
  }
  // Real browser window right above this one. Works for every site, including sign-ins.
  function apart(url = here()) {
    const { x, y } = os.monitors.area() || { x: 0, y: 0 },
      r = panes.getBoundingClientRect();
    const place = os.wm.narrow
      ? ''
      : `,popup,left=${Math.round(x + r.x)},top=${Math.round(y + r.y)},width=${Math.round(r.width)},height=${Math.round(r.height)}`;
    window.open(outside(url), '_blank', 'noopener,noreferrer' + place);
  }
  async function star() {
    const url = here(),
      i = starred(url),
      { sites } = os.prefs;
    if (i >= 0) return os.configure({ sites: sites.filter((s) => s.url !== url) });
    if (sites.length >= 40) return showNotice('Es sind bereits 40 Favoriten gespeichert.');
    const name = await ask('Favorit sichern', 'Name', short(url), 'Sichern', (n) => plain(n, 60));
    if (name) os.configure({ sites: [...os.prefs.sites, { name, url }] });
  }
  const run = {
    back: () => step(-1),
    next: () => step(1),
    reload: () => show(now()),
    add: () => {
      add();
      field.focus();
    },
    star,
    apart: () => apart(),
    force: () => {
      insisted.add(hostOf(here()));
      os.configure({ apart: os.prefs.apart.filter((h) => h !== hostOf(here())) });
      show(now());
    },
    remember: () => {
      const host = hostOf(here());
      insisted.delete(host);
      os.configure({ apart: [host, ...os.prefs.apart.filter((h) => h !== host)].slice(0, 200) });
      show(now());
    },
    hush: (b) => b.closest('.web-hint').remove(),
    forget: () => {
      jsonPut('web.recent', []);
      os.configure({ apart: [] });
      field.focus();
    },
    drop: (b) => drop(Number(b.dataset.at)),
    page: (b) => {
      const url = here();
      menu(
        b,
        [
          ['Startseite', 'house', () => visit('')],
          ['Vorwärts', 'chevron-right', now().at < now().urls.length - 1 && run.next],
          ['Neu laden', 'rotate-cw', url && run.reload],
          [starred(url) >= 0 ? 'Aus Favoriten entfernen' : 'Zu Favoriten …', 'star', url && star],
          null,
          ['In eigenem Fenster öffnen', 'picture-in-picture-2', url && (() => apart())],
          [
            'Im Browser-Tab öffnen',
            'external-link',
            url && (() => window.open(outside(url), '_blank', 'noopener,noreferrer')),
          ],
          ['Adresse kopieren', 'link', url && (() => copyText(url))],
        ],
        'Seite',
        'right',
        true,
      );
    },
  };
  function step(n) {
    now().at += n;
    show(now(), true);
  }
  for (const area of [w.tools, w.body])
    delegate(area, 'click', 'button', (b) => {
      if (b.dataset.do) return run[b.dataset.do]?.(b);
      if (b.dataset.tab) {
        at = Number(b.dataset.tab);
        paint();
        $$('[data-tab]', strip)[at]?.focus();
      }
      if (b.dataset.site) visit(os.prefs.sites[b.dataset.site].url);
      if (b.dataset.url) visit(b.dataset.url);
    });
  delegate(w.body, 'contextmenu', '[data-site]', (b, e) => {
    e.preventDefault();
    const site = os.prefs.sites[b.dataset.site];
    const change = (fn) =>
      os.configure({ sites: os.prefs.sites.flatMap((s) => (s.url === site.url ? fn(s) : s)) });
    menu(
      { x: e.clientX, y: e.clientY },
      [
        ['In neuem Tab öffnen', 'plus', () => add(site.url)],
        [
          'Umbenennen …',
          'pencil',
          async () => {
            const name = await ask('Favorit umbenennen', 'Name', site.name, 'Sichern', (n) => plain(n, 60));
            if (name) change((s) => ({ ...s, name }));
          },
        ],
        ['Entfernen', 'trash-2', () => change(() => [])],
      ],
      site.name,
    );
  });
  on(w.body, 'change', (e) => {
    if (e.target.matches('[data-engine]')) os.configure({ engine: e.target.value });
  });
  $('form', w.tools).onsubmit = (e) => {
    e.preventDefault();
    go(field.value);
  };
  field.onfocus = () => field.select();
  on(
    os.events,
    'prefs',
    () => {
      const { engine, site, url } =
        (w.body.contains(document.activeElement) && document.activeElement.dataset) || {};
      for (const t of tabs) if (!here(t)) startPage(t);
      paint();
      // The start page was drawn again. Give the focus back to the same control.
      const key = engine !== undefined ? 'engine' : site ? 'site' : url ? 'url' : '';
      if (key)
        $$('[data-' + key + ']', now().pane)
          .find((n) => n.dataset[key] === { engine, site, url }[key])
          ?.focus({ preventScroll: true });
    },
    w.signal,
  );
  // Reopening a session or arriving from another monitor. Entries come from storage, so check them.
  const saved = Array.isArray(args.data?.tabs) ? args.data.tabs.slice(0, limit) : [];
  for (const url of saved)
    try {
      add(url && parseURL(url), true);
    } catch {}
  if (!tabs.length) add();
  else {
    at = Math.min(tabs.length - 1, Math.max(0, Math.trunc(args.data.at) || 0));
    paint();
  }
  if (args.url) go(args.url);
  w.keep = () => ({ tabs: tabs.map((t) => here(t)), at });
  w.live = () =>
    tabs.some((t) => t.frame) && 'Die Seiten laden dort neu. Offene Eingaben darin gehen verloren.';
  if (!args.restoring && !args.data && !args.url) field.focus();
}
