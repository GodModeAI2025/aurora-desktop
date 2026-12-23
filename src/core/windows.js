import {
  $,
  $$,
  el,
  esc,
  uid,
  on,
  delegate,
  isNarrow,
  jsonGet,
  jsonPut,
  report,
  clamp,
  plain,
} from './base.js';
import { leaf } from './volume.js';
import { bounds, initial, tile, resize, targetFor, modes, fits, smallest, upright } from './geometry.js';
import { layouts } from '../ui/layouts.js';
import { openStrip, screenAt } from '../ui/screens.js';
import { icon, btn, appIcon } from '../ui/icons.js';
import { menu, hidePopup, showError, safe, showNotice, confirmAction } from '../ui/panels.js';

const sizes = {
  library: [942, 594],
  files: [876, 540],
  calculator: [348, 475],
  terminal: [750, 454],
  editor: [900, 565],
  browser: [1050, 680],
  install: [748, 530],
  settings: [735, 538],
  help: [770, 570],
  transfer: [695, 535],
  MDDIFF: [916, 575],
};
// A window opened on the phone gets the size it would have here.
const usual = { w: 1280, h: 750 };
const handles = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];
const chrome = `<div class="titlebar" data-grab="move">
  <div class="traffic">
    ${btn('close', 'x', 'Schließen')}${btn('min', 'minus', 'Minimieren')}${btn('max', 'maximize-2', 'Maximieren')}
  </div>
  <div class="window-name"></div><div class="window-tools"></div>
  ${btn('options', 'ellipsis', 'Fensteroptionen')}
  </div><div class="surface"></div>${handles.map((d) => '<div aria-hidden="true" class="handle ' + d + '" data-grab="' + d + '"></div>').join('')}`;
export class Windows {
  items = new Map();
  z = 1;
  space = 0;
  front = null;
  showing = false;
  loadCount = 0;
  constructor(os) {
    this.os = os;
    this.root = $('#windows');
    this.stage = $('#stage');
    this.hint = $('#snap');
    this.last = jsonGet(os.monitors.slot('session'), null);
    this.space = clamp(Number(this.last?.space) || 0, 0, 2);
    this.look();
    this.ro = new ResizeObserver(() => this.reflow());
    this.ro.observe(this.stage);
    on(window, 'blur', () =>
      queueMicrotask(() => {
        const top = document.activeElement?.closest?.('.window');
        if (top && this.items.has(top.id)) this.activate(this.items.get(top.id));
      }),
    );
    on(document, 'fullscreenchange', () => this.reflow());
    // Before the observer runs. Switching the look there would change the size it is reporting.
    on(window, 'resize', () => this.reflow());
    on(window, 'pagehide', () => this.save());
    delegate(this.root, 'pointerdown', '.window', (node, e) => {
      const w = this.items.get(node.id);
      if (!w || this.showing) return;
      this.activate(w);
      const grip = e.target.closest('[data-grab]');
      if (grip && !e.target.closest('button,a,input,select,textarea,[contenteditable]') && e.button === 0)
        this.drag(w, grip, e);
    });
    delegate(this.root, 'focusin', '.window', (node) => {
      const w = this.items.get(node.id);
      if (w && !this.showing) this.activate(w);
    });
    delegate(this.root, 'dblclick', '.titlebar', (bar, e) => {
      if (!e.target.closest('button,a,input,select,textarea'))
        this.place(this.items.get(bar.parentNode.id), 'max');
    });
    delegate(this.root, 'contextmenu', '.titlebar', (bar, e) => {
      if (e.target.closest('input')) return;
      e.preventDefault();
      const w = this.items.get(bar.parentNode.id),
        max = e.target.closest('[data-do=max]');
      if (max) return layouts(this, w, max);
      this.actions(w, { x: e.clientX, y: e.clientY });
    });
    delegate(this.root, 'click', '.traffic button,.titlebar>[data-do=options]', (b) => {
      const w = this.items.get(b.closest('.window').id);
      if (!w) return;
      switch (b.dataset.do) {
        case 'close':
          return safe(() => this.close(w));
        case 'min':
          return this.minimize(w);
        case 'max':
          return this.place(w, 'max');
        case 'options':
          return this.actions(w, b);
      }
    });
  }
  get view() {
    return { w: this.stage.clientWidth, h: this.stage.clientHeight };
  }
  get narrow() {
    return isNarrow() || this.view.w < 670;
  }
  stack(space = this.space) {
    return [...this.items.values()]
      .filter((w) => space === null || w.space === space)
      .sort((a, b) => b.z - a.z);
  }
  render(w) {
    const rect = this.narrow
      ? tile('max', this.view)
      : w.mode
        ? bounds(tile(w.mode, this.view), this.view, { w: smallest.w, h: 1 })
        : bounds(w.rect, this.view, w.min);
    w.screen = rect;
    w.node.classList.toggle('tiled', !!w.mode || this.narrow);
    w.node.classList.toggle('zoomed', w.mode === 'max' || this.narrow);
    const max = $('.traffic [data-do=max]', w.node);
    max.title = w.mode === 'max' ? 'Zurück zur Fenstergröße' : 'Maximieren';
    max.setAttribute('aria-label', max.title);
    Object.assign(w.node.style, {
      left: rect.x + 'px',
      top: rect.y + 'px',
      width: rect.w + 'px',
      height: rect.h + 'px',
      zIndex: w.z,
    });
    this.visible(w);
  }
  visible(w) {
    w.node.hidden = w.minimized || w.space !== this.space;
    w.node.inert = w.node.hidden || this.showing || (this.narrow && this.front !== w);
    w.node.classList.toggle('active', this.front === w);
    w.node.classList.toggle('covered', this.narrow && this.front !== w);
  }
  // At phone size one app fills the screen and the home screen lies underneath.
  look() {
    const { classList } = document.body,
      { narrow } = this,
      flipped = classList.contains('phone') !== narrow;
    classList.toggle('phone', narrow);
    classList.toggle('home', narrow && !this.front);
    return flipped;
  }
  reflow() {
    const flipped = this.look();
    for (const w of this.items.values()) this.render(w);
    if (flipped) {
      if (!this.narrow && !this.front) this.next();
      this.os.refreshFiles?.();
    }
    if (this.showing) this.overview(true);
  }
  open(app, args = {}) {
    hidePopup();
    this.leaveOverview();
    const previous = this.stack(null).find(
      (w) =>
        w.app.id === app.id && (args.path ? w.path === args.path : !args.alwaysNew || app.id === 'library'),
    );
    if (!args.new && previous) {
      this.activate(previous, true);
      if (previous.reopen) safe(() => previous.reopen(args));
      return previous;
    }
    const [width, height] = sizes[app.id] || [1190, 785],
      view = this.narrow ? usual : this.view;
    const rect = args.rect
      ? bounds(args.rect, view)
      : initial(view, { width, height }, (this.stack().filter((w) => !w.minimized).length % 5) * 30);
    const node = el('section', 'window', chrome);
    const ctrl = new AbortController();
    const w = {
      id: 'w-' + uid(),
      node,
      app,
      body: $('.surface', node),
      tools: $('.window-tools', node),
      signal: ctrl.signal,
      ctrl,
      mode: modes.includes(args.mode) ? args.mode : '',
      rect,
      space: [0, 1, 2].includes(args.space) ? args.space : this.space,
      z: ++this.z,
      path: args.path,
      minimized: !!args.minimized,
      min: { w: app.id === 'calculator' ? 288 : 355, h: app.id === 'calculator' ? 360 : 235 },
    };
    node.id = w.id;
    node.tabIndex = -1;
    node.dataset.app = app.id;
    w.rename = (title) => {
      w.title = title;
      node.setAttribute('aria-label', title);
      $('.window-name', node).textContent = title;
      if (w === this.front) this.os.updateTitle?.();
    };
    w.rename(app.name);
    this.items.set(w.id, w);
    this.root.append(node);
    this.render(w);
    if (!args.restoring) this.activate(w, true);
    try {
      w.ready = Promise.resolve(this.os.mount(w, args)).catch((e) => {
        if (!w.signal.aborted) showError(w.body, 'Öffnen fehlgeschlagen', report(e));
      });
    } catch (error) {
      showError(w.body, 'Start fehlgeschlagen', report(error));
    }
    if (!args.restoring) {
      this.os.recent(app);
      this.animate(w, true);
      this.changed();
    }
    return w;
  }
  animate(w, opening = false) {
    if (this.os.motionOff() || !w.node.animate || this.showing) return;
    w.effect?.cancel();
    if (opening) {
      w.effect = w.node.animate(
        [
          { transform: 'scale(.966) translateY(9px)', opacity: 0.1 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 185, easing: 'cubic-bezier(.15,.83,.21,1)' },
      );
    } else {
      const p = this.dockPoint(w);
      w.effect = w.node.animate(
        [
          { transform: p, opacity: 0.2 },
          { transform: 'none', opacity: 1 },
        ],
        { duration: 230, easing: 'cubic-bezier(.15,.8,.2,1)' },
      );
    }
  }
  dockPoint(w) {
    const b = this.os.dockItem?.(w.app.id)?.getBoundingClientRect();
    const { x, y, width, height } = w.node.getBoundingClientRect();
    return (
      'translate(' +
      ((b ? b.left + b.width / 2 : innerWidth / 2) - x - width / 2) +
      'px,' +
      ((b ? b.top : innerHeight) - y - height / 2) +
      'px) scale(.15)'
    );
  }
  async close(w = this.front, force = false) {
    if (!w || !this.items.has(w.id) || w.closing) return;
    w.closing = true;
    try {
      if (!force && w.beforeClose && !(await w.beforeClose())) return false;
      this.leaveOverview();
      this.items.delete(w.id);
      w.ctrl.abort();
      w.node.remove();
      if (this.front === w) this.next();
      this.changed();
      return true;
    } finally {
      w.closing = false;
    }
  }
  async closeAll() {
    const items = this.stack();
    if (
      !items.length ||
      !(await confirmAction(
        'Alle Fenster schließen?',
        'Laufende Apps auf diesem Schreibtisch werden beendet. Sichere offene Änderungen in den Apps vor dem Schließen.',
        'Fenster schließen',
        true,
      ))
    )
      return;
    for (const w of items) await this.close(w);
  }
  minimize(w = this.front, noAnimation = false) {
    if (!w || w.minimized) return;
    this.leaveOverview();
    w.effect?.cancel();
    // The home screen covers nothing. An app left behind stays open and returns with a wider window.
    w.minimized = !this.narrow;
    if (!noAnimation && !this.os.motionOff() && w.node.animate) {
      const effect = (w.effect = w.node.animate(
        [
          { transform: 'none', opacity: 1 },
          { transform: this.dockPoint(w), opacity: 0 },
        ],
        { duration: 230, easing: 'cubic-bezier(.5,0,.7,.25)' },
      ));
      effect.onfinish = () => this.visible(w);
    }
    if (this.front === w) this.next();
    this.visible(w);
    if (!noAnimation && w.effect?.playState === 'running' && !this.os.motionOff()) {
      w.node.hidden = false;
      w.node.classList.remove('covered');
    }
    this.changed();
  }
  activate(w, focus = false) {
    if (!w || !this.items.has(w.id)) return;
    if (this.showing) this.leaveOverview();
    const minimized = w.minimized;
    if (this.front !== w || minimized || w.space !== this.space) {
      const was = this.space;
      this.space = w.space;
      w.minimized = false;
      this.front = w;
      w.node.style.zIndex = w.z = ++this.z;
      for (const win of this.items.values()) this.visible(win);
      if (was !== this.space) showNotice(this.os.prefs.spaces[this.space], null, '', 1400);
      if (minimized || this.narrow) this.animate(w);
      this.changed();
    }
    if (focus) w.node.focus({ preventScroll: true });
  }
  next() {
    this.front = null;
    const w = !this.narrow && this.stack().find((w) => !w.minimized);
    if (w) this.activate(w, true);
    else {
      for (const t of this.items.values()) this.visible(t);
      this.stage.focus({ preventScroll: true });
      this.changed();
    }
  }
  cycle() {
    const list = this.stack().filter((w) => !w.minimized);
    // Nothing is in front on the home screen. The app used last comes back first.
    const w = this.front ? list.slice(1).at(-1) : list[0];
    this.activate(w || this.stack().find((w) => w.minimized), true);
  }
  home() {
    this.leaveOverview();
    this.minimize();
  }
  reveal() {
    if (this.narrow) return this.front ? this.home() : this.cycle();
    this.leaveOverview();
    if (this.stack().some((w) => !w.minimized)) {
      this.hiddenSet = this.stack()
        .filter((w) => !w.minimized)
        .reverse();
      for (const w of this.hiddenSet) w.minimized = true;
      this.next();
    } else {
      const old = this.hiddenSet?.filter((w) => this.items.has(w.id) && w.space === this.space);
      for (const w of old?.length ? old : this.stack().reverse()) w.minimized = false;
      this.hiddenSet = [];
      this.next();
    }
    this.changed();
  }
  switchTo(n) {
    if (![0, 1, 2].includes(n)) return;
    this.leaveOverview();
    this.space = n;
    this.next();
    this.changed();
    showNotice(this.os.prefs.spaces[n], null, '', 1400);
  }
  send(w, n) {
    if (![0, 1, 2].includes(n) || n === w.space) return;
    w.space = n;
    this.next();
    this.visible(w);
    this.changed();
    showNotice(
      w.title + ' liegt auf „' + this.os.prefs.spaces[n] + '“.',
      () => this.activate(w, true),
      'Anzeigen',
    );
  }
  place(w, mode, keep = false) {
    if (!w) return;
    if (this.narrow) {
      this.overview();
      return;
    }
    const { view } = this;
    if (mode !== 'center' && !fits(mode, view))
      return showNotice('Für diese Aufteilung ist die Fläche zu klein.');
    // A cursor inside the window stays where it is.
    this.activate(w, !w.node.contains(document.activeElement));
    const from = w.node.getBoundingClientRect();
    if (mode === 'center') {
      const { w: width, h: height } = bounds(w.rect, view, w.min);
      w.rect = bounds(
        { x: (view.w - width) / 2, y: (view.h - height) / 2, w: width, h: height },
        view,
        w.min,
      );
      w.mode = '';
    } else w.mode = !keep && w.mode === mode ? '' : mode;
    this.render(w);
    // A narrow window may show another copy of the field that was in use, as the library does.
    const used = document.activeElement;
    if (w.node.contains(used) && !used.getClientRects().length) {
      const twin = $$('input', w.node).find(
        (f) => f.ariaLabel === used.ariaLabel && f.getClientRects().length,
      );
      (twin || w.node).focus({ preventScroll: true });
    }
    this.changed();
    if (!this.os.motionOff() && w.node.animate) {
      const to = w.node.getBoundingClientRect();
      w.effect?.cancel();
      w.effect = w.node.animate(
        [
          {
            transformOrigin: '0 0',
            transform: `translate(${from.x - to.x}px,${from.y - to.y}px) scale(${from.width / to.width},${from.height / to.height})`,
          },
          { transformOrigin: '0 0', transform: 'none' },
        ],
        { duration: 218, easing: 'cubic-bezier(.19,.8,.26,1)' },
      );
    }
  }
  arrange() {
    if (this.narrow) return this.overview();
    let list = this.stack().filter((w) => !w.minimized);
    if (!list.length) {
      showNotice('Öffne zuerst ein Programm.');
      return;
    }
    const { view } = this,
      tall = upright(view),
      all = (...keys) => keys.every((k) => fits(k, view)) && keys;
    const places = (list.length === 1 && ['max']) ||
      (list.length === 2 && tall && all('top', 'bottom')) ||
      (list.length === 3 && (tall || view.w >= 1212) && all('third-1', 'third-2', 'third-3')) ||
      (list.length > 2 && all('left-top', 'right-top', 'left-bottom', 'right-bottom')) || ['left', 'right'];
    for (let i = list.length - 1; i >= 0; i--) {
      if (i >= places.length) this.minimize(list[i], true);
      else this.place(list[i], places[i], true);
    }
  }
  actions(w, anchor) {
    const { app } = w;
    const mode = (key, title, symbol) => [title, symbol, () => this.place(w, key, true), '', w.mode === key];
    menu(
      anchor,
      [
        [this.narrow ? 'Zum Home-Bildschirm' : 'Minimieren', 'minus', () => this.minimize(w), '⌥ M'],
        ...(!this.narrow
          ? [
              mode('', 'Freies Fenster', 'panels-top-left'),
              mode('max', 'Maximieren', 'maximize'),
              ['Anordnen …', 'layout-grid', () => layouts(this, w, anchor)],
            ]
          : []),
        ['Fensterübersicht', 'layout-dashboard', () => this.overview(), '⌥ ↑'],
        null,
        ...this.os.prefs.spaces.map(
          (s, i) =>
            i !== w.space && ['Nach „' + s + '“ bewegen', 'arrow-right-square', () => this.send(w, i)],
        ),
        ...this.os.monitors
          .list()
          .map((m) => ['Auf Monitor ' + m.n + ' bewegen', 'monitor-up', () => this.os.monitors.move(w, m.n)]),
        null,
        ...this.os.appChoices(app, w),
        null,
        ['Schließen', 'x', () => this.close(w)],
      ],
      'Fensteroptionen',
      'right',
      true,
    );
  }
  showHint(r, above = false) {
    this.hint.hidden = !r;
    this.hint.classList.toggle('above', above);
    if (r)
      Object.assign(this.hint.style, {
        left: r.x + 'px',
        top: r.y + 'px',
        width: r.w + 'px',
        height: r.h + 'px',
      });
  }
  // The part of a window that reaches over from the monitor next to this one.
  showGuest(g) {
    if (!g) {
      this.guest?.remove();
      this.guest = null;
      return;
    }
    if (!this.guest) {
      const app = this.os.apps.get(g.app) || { id: g.app, icon: 'image', tint: 'aqua' };
      this.guest = el(
        'div',
        'window guest active',
        `<div class="titlebar"><div class="window-name">${esc(g.title)}</div></div><div class="surface">${appIcon(app)}</div>`,
      );
      this.guest.setAttribute('aria-hidden', 'true');
      this.stage.append(this.guest);
    }
    Object.assign(this.guest.style, {
      left: g.x + 'px',
      top: g.y + 'px',
      width: g.w + 'px',
      height: g.h + 'px',
    });
  }
  drag(w, grip, e) {
    if (this.narrow || w.minimized) return;
    const handle = grip.dataset.grab,
      ox = e.clientX,
      oy = e.clientY;
    if (w.mode && handle !== 'move') return;
    let base = w.screen,
      started = false,
      target = '',
      raf = 0,
      px = ox,
      py = oy,
      screen = null,
      beyond = 0,
      strip = null,
      drop = null;
    const startRect = w.rect,
      startMode = w.mode,
      stage = this.stage.getBoundingClientRect(),
      { monitors } = this.os;
    const paint = () => {
      raf = 0;
      if (handle === 'move') {
        const x = base.x + px - ox,
          y = base.y + py - oy;
        w.rect = bounds({ ...base, x, y }, this.view, w.min);
        const outside = px < 0 || py < 0 || px >= innerWidth || py >= innerHeight,
          over = outside ? monitors.under(screen.x, screen.y) : 0;
        Object.assign(screen, {
          dx: ox - stage.left - base.x,
          dy: oy - stage.top - base.y,
          title: w.title,
          app: w.app.id,
        });
        // With a neighbour next to it the window slides out of this screen instead of stopping.
        const reaching = monitors.reach(screen);
        w.node.style.transform = reaching ? `translate(${x - w.rect.x}px,${y - w.rect.y}px)` : '';
        beyond = over;
        if (!outside && py < stage.top && monitors.peers.size) strip ??= openStrip(this.os);
        drop = strip && screenAt(strip, this.os, px, py, w.rect);
        const area = beyond || drop ? '' : targetFor(px - stage.left, py - stage.top, this.view);
        if (area !== target) this.showHint(area && tile(area, this.view));
        target = area;
      } else w.rect = resize(base, handle, px - ox, py - oy, this.view, w.min);
      this.render(w);
    };
    const ctrl = new AbortController(),
      s = ctrl.signal;
    grip.setPointerCapture(e.pointerId);
    on(
      grip,
      'pointermove',
      (ev) => {
        if (ev.pointerId !== e.pointerId) return;
        px = ev.clientX;
        py = ev.clientY;
        screen = { x: ev.screenX, y: ev.screenY, w: w.rect.w, h: w.rect.h };
        if (!started) {
          if (Math.hypot(px - ox, py - oy) < 3) return;
          started = true;
          if (handle === 'move') monitors.ask();
          w.effect?.cancel();
          document.body.classList.add('dragging');
          if (w.mode) {
            const x = ox - stage.left - (w.rect.w * (ox - stage.left - base.x)) / base.w;
            base = { ...w.rect, x, y: base.y };
            w.mode = '';
          }
        }
        if (!raf) raf = requestAnimationFrame(paint);
      },
      s,
    );
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      ctrl.abort();
      document.body.classList.remove('dragging');
      if (raf) cancelAnimationFrame(raf);
      if (started) {
        if (ev.type !== 'pointercancel') paint();
        const goal = beyond || (drop && drop.n !== monitors.n && drop.n);
        monitors.reach();
        w.node.style.transform = '';
        if (goal || ev.type === 'pointercancel') {
          w.rect = startRect;
          w.mode = startMode;
        } else {
          w.mode = target;
          if (target) w.rect = startRect;
        }
        this.render(w);
        this.changed();
        if (goal && ev.type !== 'pointercancel')
          safe(() =>
            beyond ? monitors.move(w, goal, screen) : monitors.move(w, goal, null, false, drop.place),
          );
      }
      strip?.remove();
      this.showHint(null);
    };
    for (const evt of ['pointerup', 'pointercancel', 'lostpointercapture']) on(grip, evt, end, s);
    // Another tab may fetch the window in the middle of the drag.
    on(w.signal, 'abort', () => end({ type: 'pointercancel', pointerId: e.pointerId }), s);
  }
  // At phone size the card at this place stands in the middle, 0 is the app used last.
  overview(refresh = false, at = refresh ? this.card : 0) {
    if (this.showing && !refresh) {
      this.leaveOverview();
      return;
    }
    hidePopup();
    this.showing = true;
    this.root.style.transform = '';
    const overlay = $('#switcher'),
      list = this.stack();
    const narrow = this.narrow;
    document.body.classList.add('overview');
    overlay.hidden = false;
    overlay.className = narrow ? 'cards' : '';
    overlay.innerHTML = `<section class="spacebar" aria-label="Schreibtische">
      ${this.os.prefs.spaces.map((s, i) => `<button data-index="${i}" aria-pressed="${i === this.space}"><span>${esc(s)}</span><b>${this.stack(i).length}</b></button>`).join('')}
      ${btn('end', 'x', 'Übersicht schließen')}
    </section><div class="overview-grid"></div>`;
    const grid = $('.overview-grid', overlay);
    if (!list.length)
      grid.innerHTML = `<div class="empty"><strong>Hier ist noch kein Fenster geöffnet.</strong><button class="button" data-do="apps">Programme öffnen</button>
        ${this.last?.windows?.length ? '<button class="button" data-do="last">Letzte Sitzung öffnen</button>' : ''}
        ${this.os.layout ? '<button class="button" data-do="layout">Gesicherte Anordnung öffnen</button>' : ''}</div>`;
    const columns = Math.max(1, Math.ceil(Math.sqrt((list.length * (this.view.w / this.view.h)) / 1.55)));
    const rows = Math.ceil(list.length / columns);
    const compact = !narrow && (this.view.h / Math.max(1, rows) < 145 || this.view.w / columns < 180);
    overlay.classList.toggle('compact', compact);
    if (narrow) {
      const scale = Math.min((grid.clientHeight - 58) / this.view.h, 0.74);
      grid.style.setProperty('--card', Math.round(this.view.w * scale + 16) + 'px');
      grid.style.setProperty('--tall', Math.round(this.view.h * scale + 58) + 'px');
    } else if (!compact) {
      grid.style.gridTemplateColumns = 'repeat(' + columns + ',minmax(0,1fr))';
      grid.style.gridTemplateRows = 'repeat(' + Math.max(1, rows) + ',minmax(0,1fr))';
    }
    for (const w of list) {
      const b = el(
        'button',
        'overview-item',
        appIcon(w.app) + '<span>' + esc(w.title) + '</span>' + (w.minimized ? icon('minus', 14) : ''),
      );
      b.dataset.window = w.id;
      if (narrow) {
        const card = el('div', 'overview-card', btn('close', 'x', w.title + ' schließen'));
        card.prepend(b);
        grid.append(card);
      } else grid.append(b);
      w.effect?.cancel();
      w.node.inert = true;
      w.node.hidden = compact;
      w.node.classList.remove('covered');
    }
    if (!compact) {
      const origin = this.stage.getBoundingClientRect();
      $$('[data-window]', grid).forEach((b, index) => {
        const w = list[index];
        if (!w) return;
        const rect = b.getBoundingClientRect(),
          r = w.screen;
        const s = Math.min((rect.width - 16) / r.w, (rect.height - 58) / r.h, 1);
        const x = rect.x - origin.x - r.x + (rect.width - r.w * s) / 2;
        const y = rect.y - origin.y - r.y + (narrow ? 45 : 0) + (rect.height - 45 - r.h * s) / 2;
        w.node.style.transform = 'translate(' + x + 'px,' + y + 'px) scale(' + s + ')';
      });
    }
    const cards = $$('.overview-card', grid);
    this.card = clamp(at, 0, Math.max(0, cards.length - 1));
    if (cards.length) {
      const middle = (node) => node.getBoundingClientRect().left + node.clientWidth / 2;
      // The windows stay where they are in the page. A moved iframe would start again.
      grid.onscroll = () => {
        if (!grid.isConnected) return;
        this.root.style.transform = `translateX(${-grid.scrollLeft}px)`;
        const far = cards.map((c) => Math.abs(middle(c) - middle(grid)));
        this.card = far.indexOf(Math.min(...far));
      };
      grid.scrollLeft = middle(cards[this.card]) - middle(grid);
      grid.onscroll();
    }
    overlay.onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return narrow ? this.home() : this.leaveOverview();
      if (b.dataset.do === 'close') {
        const w = this.items.get(b.previousElementSibling.dataset.window),
          at = cards.indexOf(b.parentNode);
        return safe(async () => {
          if ((await this.close(w)) && this.stack().length) this.overview(false, at);
        });
      }
      if (b.dataset.window) this.activate(this.items.get(b.dataset.window), true);
      else if (b.dataset.index !== undefined) {
        const n = Number(b.dataset.index);
        if (this.space === n) return this.leaveOverview();
        this.leaveOverview();
        this.space = n;
        this.next();
        this.changed();
        this.overview();
      } else if (b.dataset.do === 'apps') this.os.launch('library');
      else if (b.dataset.do === 'last') safe(() => this.restore());
      else if (b.dataset.do === 'layout') safe(() => this.restore(this.os.layout));
      else this.leaveOverview();
    };
    this.root.inert = true;
    $('#shortcuts').inert = true;
    ($$('button[data-window]', overlay)[this.card] || $('button[aria-pressed=true]', overlay)).focus({
      preventScroll: true,
    });
  }
  leaveOverview() {
    if (!this.showing) return;
    this.showing = false;
    document.body.classList.remove('overview');
    const overlay = $('#switcher');
    overlay.hidden = true;
    overlay.replaceChildren();
    this.root.inert = false;
    this.root.style.transform = '';
    $('#shortcuts').inert = false;
    for (const w of this.items.values()) {
      w.node.style.transform = '';
      this.visible(w);
    }
    (this.front?.node || this.stage).focus({ preventScroll: true });
  }
  entry(w) {
    return {
      app: w.app.id,
      space: w.space,
      rect: w.rect,
      mode: w.mode,
      minimized: w.minimized,
      path: w.path || undefined,
      section: w.section || undefined,
      online: !!w.online,
      data: w.keep?.(),
    };
  }
  snapshot() {
    return {
      space: this.space,
      windows: this.stack(null)
        .reverse()
        .filter((w) => w.app.id !== 'viewer')
        .map((w) => this.entry(w)),
    };
  }
  // Saved sessions and windows arriving from another tab pass the same checks.
  accepts(entry) {
    const app = this.os.apps.get(entry?.app);
    return (
      (app ? !app.features.includes('tab') : entry?.app === 'viewer' && !!entry.path) &&
      !(entry.path && !this.os.fs.get(entry.path)) &&
      [0, 1, 2].includes(entry.space) &&
      modes.includes(entry.mode) &&
      !!entry.rect &&
      ['x', 'y', 'w', 'h'].every((k) => Number.isFinite(entry.rect[k]))
    );
  }
  adopt(entry) {
    if (!this.accepts(entry)) return;
    const { app, path, section, rect, mode, space, data } = entry;
    if (app === 'viewer') return this.os.openFile(path, { preview: true, new: true, rect, mode, space });
    // One library per monitor is enough. A document that is already open here comes to the front.
    const fresh = !path && app !== 'library';
    return this.os.launch(app, {
      ...{ new: fresh, path, section, rect, mode, space, data },
      online: !!entry.online,
    });
  }
  async restore(session = this.last) {
    if (!Array.isArray(session?.windows)) return;
    if (
      !(await confirmAction(
        'Arbeitsstand öffnen?',
        'Aurora öffnet fehlende Fenster und ordnet sie wie gespeichert an. Web-Apps können dabei ihre Projektseiten laden. Offene Eingaben bleiben in ihren Fenstern.',
        'Öffnen',
      ))
    )
      return;
    const used = new Set(),
      apart = new Set(),
      lost = new Set();
    for (const entry of session.windows.slice(0, 48)) {
      const app = this.os.apps.get(entry?.app);
      if (app?.features.includes('tab')) apart.add(app.name);
      else if (!app || !this.accepts(entry))
        lost.add(entry?.path ? leaf(plain(entry.path, 300)) : app?.name || 'eine App');
      if (!app || !this.accepts(entry)) continue;
      const existing = this.stack(null).find(
        (w) =>
          !used.has(w) &&
          w.app === app &&
          (!entry.path || w.path === entry.path) &&
          (!entry.data?.tabs || String(w.keep?.()?.tabs) === String(entry.data.tabs)) &&
          !!w.online === !!entry.online,
      );
      const w =
        existing ||
        this.os.launch(app.id, {
          restoring: true,
          new: true,
          path: entry.path,
          section: entry.section,
          online: !!entry.online,
          space: entry.space,
          minimized: entry.minimized,
          data: entry.data,
        });
      if (!w?.node) continue;
      used.add(w);
      Object.assign(w, {
        space: entry.space,
        rect: entry.rect,
        mode: entry.mode,
        minimized: !!entry.minimized,
        z: ++this.z,
      });
      this.render(w);
    }
    this.switchTo([0, 1, 2].includes(session.space) ? session.space : 0);
    if (lost.size) showNotice('Nicht mehr vorhanden: ' + [...lost].join(', ') + '.', null, '', 9000);
    // Up to 1.1.1 these pages opened in a window.
    if (apart.size)
      showNotice(
        [...apart].join(', ') + ' startet jetzt im eigenen Tab, zu finden unter „Programme → GitHub“.',
        null,
        '',
        9000,
      );
    if (this.narrow && this.stack().length) this.overview();
  }
  save() {
    // An Aurora shown inside a web page must not replace the session of the real one.
    if (!this.os.ready || window.top !== window) return;
    const now = this.snapshot(),
      own = (list) => list?.some?.((w) => w?.app !== 'library');
    // The library opens by itself. Until something else was open the last session stays available.
    this.used ||= own(now.windows);
    if (!this.used && own(this.last?.windows)) now.windows = this.last.windows;
    jsonPut(this.os.monitors.slot('session'), now);
  }
  changed() {
    this.look();
    this.save();
    this.os.syncShell?.();
    this.os.events.dispatchEvent(new Event('windows'));
  }
}
